// Minimal Zero-Dependency Go Client for TravelKit Hosted MCP.
// Run from this directory: go run .
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"
)

const (
	defaultMCPURL = "https://mcp.travelkit.dev/mcp"
	protocolVer   = "2025-11-25"
)

type client struct {
	url       string
	sessionID string
	nextID    int
	http      *http.Client
}

type rpcEnvelope struct {
	Result json.RawMessage `json:"result"`
	Error  *struct {
		Code    int    `json:"code"`
		Message string `json:"message"`
	} `json:"error"`
}

func (c *client) rpc(method string, params any) (json.RawMessage, error) {
	c.nextID++
	body, err := json.Marshal(map[string]any{
		"jsonrpc": "2.0",
		"id":      c.nextID,
		"method":  method,
		"params":  params,
	})
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequest(http.MethodPost, c.url, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json, text/event-stream")
	req.Header.Set("MCP-Protocol-Version", protocolVer)
	req.Header.Set("User-Agent", "travelkit-go-mcp-starter/0.1")
	if c.sessionID != "" {
		req.Header.Set("Mcp-Session-Id", c.sessionID)
	}

	res, err := c.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return nil, fmt.Errorf("HTTP %d from %s", res.StatusCode, c.url)
	}
	if sid := res.Header.Get("Mcp-Session-Id"); sid != "" {
		c.sessionID = sid
	}
	raw, err := io.ReadAll(res.Body)
	if err != nil {
		return nil, err
	}
	if strings.Contains(res.Header.Get("Content-Type"), "text/event-stream") {
		raw, err = lastSSEData(raw)
		if err != nil {
			return nil, err
		}
	}
	var env rpcEnvelope
	if err := json.Unmarshal(raw, &env); err != nil {
		return nil, fmt.Errorf("decode %s response: %w", method, err)
	}
	if env.Error != nil {
		return nil, fmt.Errorf("%s failed: JSON-RPC error %d: %s", method, env.Error.Code, env.Error.Message)
	}
	return env.Result, nil
}

func lastSSEData(raw []byte) ([]byte, error) {
	var last []byte
	for _, line := range strings.Split(string(raw), "\n") {
		line = strings.TrimSuffix(line, "\r")
		if data, ok := strings.CutPrefix(line, "data:"); ok {
			if trimmed := strings.TrimSpace(data); trimmed != "" {
				last = []byte(trimmed)
			}
		}
	}
	if len(last) == 0 {
		return nil, fmt.Errorf("no data event in SSE response")
	}
	return last, nil
}

func run(c *client, out io.Writer) error {
	if _, err := c.rpc("initialize", map[string]any{
		"protocolVersion": protocolVer,
		"capabilities":    map[string]any{},
		"clientInfo":      map[string]string{"name": "travelkit-go-mcp-starter", "version": "0.1"},
	}); err != nil {
		return err
	}

	listedRaw, err := c.rpc("tools/list", map[string]any{})
	if err != nil {
		return err
	}
	var listed struct {
		Tools []json.RawMessage `json:"tools"`
	}
	if err := json.Unmarshal(listedRaw, &listed); err != nil {
		return fmt.Errorf("decode tools/list: %w", err)
	}
	fmt.Fprintf(out, "Connected to %s — %d tools available.\n", c.url, len(listed.Tools))

	calledRaw, err := c.rpc("tools/call", map[string]any{
		"name":      "airport_distance",
		"arguments": map[string]string{"from": "IST", "to": "LHR"},
	})
	if err != nil {
		return err
	}
	var called struct {
		StructuredContent json.RawMessage `json:"structuredContent"`
		Content           json.RawMessage `json:"content"`
	}
	if err := json.Unmarshal(calledRaw, &called); err != nil {
		return fmt.Errorf("decode tools/call: %w", err)
	}
	result := bytes.TrimSpace(called.StructuredContent)
	if len(result) == 0 || bytes.Equal(result, []byte("null")) {
		result = called.Content
	}
	var pretty bytes.Buffer
	if err := json.Indent(&pretty, result, "", "  "); err != nil {
		return fmt.Errorf("decode airport_distance result: %w", err)
	}
	fmt.Fprintf(out, "\nairport_distance(IST -> LHR):\n%s\n", pretty.String())
	return nil
}

func main() {
	mcpURL := os.Getenv("TRAVELKIT_MCP_URL")
	if mcpURL == "" {
		mcpURL = defaultMCPURL
	}
	c := &client{url: mcpURL, http: &http.Client{Timeout: 15 * time.Second}}
	if err := run(c, os.Stdout); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
