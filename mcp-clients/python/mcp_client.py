"""Minimal Zero-Dependency Python 3.10+ Client for TravelKit Hosted MCP.

Run:
    python3 mcp_client.py
"""

from __future__ import annotations

import json
import os
import time
import urllib.request

MCP_URL = os.environ.get("TRAVELKIT_MCP_URL", "https://mcp.travelkit.dev/mcp")


def mcp_rpc(method: str, params: dict | None = None) -> dict:
    payload = json.dumps(
        {
            "jsonrpc": "2.0",
            "id": int(time.time() * 1000),
            "method": method,
            "params": params or {},
        }
    ).encode("utf-8")

    req = urllib.request.Request(
        MCP_URL,
        data=payload,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json, text/event-stream",
            "MCP-Protocol-Version": "2025-11-25",
            "User-Agent": "travelkit-python-mcp-starter/0.1",
        },
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        raw = resp.read().decode("utf-8")
        content_type = resp.headers.get("Content-Type", "")
        if "text/event-stream" in content_type:
            data_lines = [
                line[5:].strip()
                for line in raw.splitlines()
                if line.startswith("data:") and line[5:].strip()
            ]
            return json.loads(data_lines[-1])
        return json.loads(raw)


def main() -> None:
    listed = mcp_rpc("tools/list")
    tools = listed.get("result", {}).get("tools", [])
    print(f"Connected to {MCP_URL} — {len(tools)} tools available.")

    dist = mcp_rpc(
        "tools/call",
        {"name": "airport_distance", "arguments": {"from": "IST", "to": "LHR"}},
    )
    print("\nairport_distance(IST -> LHR):")
    print(json.dumps(dist.get("result", {}), indent=2))


if __name__ == "__main__":
    main()
