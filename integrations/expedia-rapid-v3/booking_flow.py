#!/usr/bin/env python3
"""
Contract-shaped Expedia Group Rapid API v3 end-to-end lodging booking client (Python stdlib only).

Set EXPEDIA_BASE_URL, EAN_API_KEY, EAN_SECRET, and TRAVELKIT_ALLOW_LIVE=true to switch from
https://mock.travelkit.dev/expedia-rapid to https://api.ean.com.
"""
import hashlib
import json
import os
import time
import urllib.parse
import urllib.request

BASE_URL = os.getenv("EXPEDIA_BASE_URL", "https://mock.travelkit.dev/expedia-rapid").rstrip("/")
_PARSED = urllib.parse.urlparse(BASE_URL)
if _PARSED.scheme not in {"http", "https"} or not _PARSED.hostname:
    raise RuntimeError(f"EXPEDIA_BASE_URL must be an http(s) URL (got {BASE_URL!r}).")
_HOST = _PARSED.hostname
_IS_MOCK = _HOST in {"mock.travelkit.dev", "localhost", "127.0.0.1"}
if not _IS_MOCK and os.getenv("TRAVELKIT_ALLOW_LIVE") != "true":
    raise RuntimeError(
        f"Refusing to run booking starter against non-mock host ({BASE_URL}) without TRAVELKIT_ALLOW_LIVE=true."
    )
if not _IS_MOCK and (not os.getenv("EAN_API_KEY") or not os.getenv("EAN_SECRET")):
    raise RuntimeError("Non-mock targets require explicit EAN_API_KEY and EAN_SECRET.")
API_KEY = os.getenv("EAN_API_KEY", "tk_demo_key")
SECRET = os.getenv("EAN_SECRET", "tk_demo_secret")
PROPERTY_ID = os.getenv("PROPERTY_ID", "10001")


def ean_headers(extra=None):
    ts = str(int(time.time()))
    sig = hashlib.sha512(f"{API_KEY}{SECRET}{ts}".encode()).hexdigest()
    headers = {
        "Authorization": f"EAN apikey={API_KEY},signature={sig},timestamp={ts}",
        "Accept": "application/json",
        "Customer-Ip": "203.0.113.10",
        "User-Agent": "TravelKitExpediaPythonStarter/1.0",
    }
    if extra:
        headers.update(extra)
    return headers


def http_json(method, path, body=None):
    if not isinstance(path, str) or not path.startswith("/") or path.startswith("//"):
        raise RuntimeError(f"Refusing non-relative path: {path!r}")
    target = f"{BASE_URL}{path}"
    parsed_target = urllib.parse.urlparse(target)
    if parsed_target.scheme != _PARSED.scheme or parsed_target.netloc != _PARSED.netloc:
        raise RuntimeError(f"Refusing cross-origin target: {target!r}")
    data = json.dumps(body).encode() if body is not None else None
    headers = ean_headers({"Content-Type": "application/json"} if body is not None else None)
    req = urllib.request.Request(target, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=15) as resp:
        raw = resp.read().decode()
        return resp.status, (json.loads(raw) if raw else None)


def main():
    # 1. Availability
    qs = urllib.parse.urlencode(
        {
            "checkin": "2027-06-10",
            "checkout": "2027-06-13",
            "currency": "EUR",
            "country_code": "TR",
            "language": "en-US",
            "occupancy": "2",
            "property_id": PROPERTY_ID,
            "sales_channel": "website",
            "sales_environment": "hotel_only",
        }
    )
    status, avail = http_json("GET", f"/v3/properties/availability?{qs}")
    assert status == 200 and avail, "Expected available property"
    rate = avail[0]["rooms"][0]["rates"][0]
    pc_href = next(iter(rate["bed_groups"].values()))["links"]["price_check"]["href"]
    print("1. Availability total:", rate["occupancy_pricing"]["2"]["totals"]["inclusive"]["request_currency"])

    # 2. Price Check
    status, pc = http_json("GET", pc_href)
    print("2. Price Check status:", pc["status"])
    if pc["status"] == "sold_out":
        return

    # 3. Create Itinerary
    status, booked = http_json(
        "POST",
        pc["links"]["book"]["href"],
        body={
            "affiliate_reference_id": f"PY-STARTER-{int(time.time())}",
            "email": "developer@example.com",
            "rooms": [{"given_name": "Ada", "family_name": "Lovelace", "smoking": False}],
            "payments": [{"type": "affiliate_collect"}],
        },
    )
    assert status == 201
    print("3. Booked itinerary_id:", booked["itinerary_id"])

    # 4. Cancel
    status, _ = http_json("DELETE", booked["links"]["cancel"]["href"])
    assert status == 204
    print("4. Canceled itinerary (204 No Content).")


if __name__ == "__main__":
    main()
