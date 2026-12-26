package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestRunOffline(t *testing.T) {
	const sessionID = "test-session"
	calls := map[string]int{}
	var activeSession string

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			ID     json.RawMessage `json:"id"`
			Method string          `json:"method"`
			Params json.RawMessage `json:"params"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			t.Errorf("decode request: %v", err)
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		calls[req.Method]++
		if r.Header.Get("MCP-Protocol-Version") != protocolVer {
			t.Errorf("%s protocol header = %q", req.Method, r.Header.Get("MCP-Protocol-Version"))
		}
		if activeSession != "" && r.Header.Get("Mcp-Session-Id") != activeSession {
			t.Errorf("%s session header = %q, want %q", req.Method, r.Header.Get("Mcp-Session-Id"), activeSession)
		}
		reply := func(result any) []byte {
			b, _ := json.Marshal(map[string]any{"jsonrpc": "2.0", "id": req.ID, "result": result})
			return b
		}
		switch req.Method {
		case "initialize":
			activeSession = sessionID
			w.Header().Set("Content-Type", "application/json")
			w.Header().Set("Mcp-Session-Id", sessionID)
			w.Write(reply(map[string]any{"protocolVersion": protocolVer, "capabilities": map[string]any{}}))
		case "tools/list":
			w.Header().Set("Content-Type", "text/event-stream")
			w.Write([]byte("event: message\ndata: " + string(reply(map[string]any{
				"tools": []map[string]any{{"name": "airport_distance"}, {"name": "evaluate_shy_yolcu"}},
			})) + "\n\n"))
		case "tools/call":
			var call struct {
				Name      string            `json:"name"`
				Arguments map[string]string `json:"arguments"`
			}
			if err := json.Unmarshal(req.Params, &call); err != nil {
				t.Errorf("decode tool call: %v", err)
			}
			if call.Name != "airport_distance" || call.Arguments["from"] != "IST" || call.Arguments["to"] != "LHR" {
				t.Errorf("unexpected tool call: %+v", call)
			}
			w.Header().Set("Content-Type", "application/json")
			w.Write(reply(map[string]any{
				"structuredContent": map[string]any{"from": "IST", "to": "LHR", "greatCircleKm": 2488.3},
				"content":           []map[string]any{{"type": "text", "text": "ignored fallback"}},
			}))
		default:
			t.Errorf("unexpected method %q", req.Method)
			http.Error(w, "unknown method", http.StatusBadRequest)
		}
	}))
	defer srv.Close()

	var out bytes.Buffer
	if err := run(&client{url: srv.URL, http: srv.Client()}, &out); err != nil {
		t.Fatalf("run: %v", err)
	}
	for _, method := range []string{"initialize", "tools/list", "tools/call"} {
		if calls[method] != 1 {
			t.Errorf("%s called %d times, want 1", method, calls[method])
		}
	}
	got := out.String()
	for _, want := range []string{
		"Connected to " + srv.URL + " — 2 tools available.",
		"airport_distance(IST -> LHR):",
		`"greatCircleKm": 2488.3`,
	} {
		if !strings.Contains(got, want) {
			t.Errorf("output missing %q:\n%s", want, got)
		}
	}
}
