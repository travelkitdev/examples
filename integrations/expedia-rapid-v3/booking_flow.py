#!/usr/bin/env python3
"""
Contract-shaped Expedia Group Rapid API v3 end-to-end lodging booking client (Python stdlib only).

Set EXPEDIA_BASE_URL, EAN_API_KEY, EAN_SECRET, and TRAVELKIT_ALLOW_LIVE=true to switch from
https://mock.travelkit.dev/expedia-rapid to https://test.ean.com or https://api.ean.com.
Live writes (create/cancel itinerary) also require TTY confirmation or TRAVELKIT_CONFIRM_LIVE_WRITE=yes.
Pass PROPERTY_ID=99001 to exercise +12% price_changed handling (set TRAVELKIT_ACCEPT_PRICE_CHANGE=yes
only after explicit traveler re-confirmation).
"""
import gzip
import hashlib
import json
import os
import sys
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
        "Authorization": f"EAN APIKey={API_KEY},Signature={sig},timestamp={ts}",
        "Accept": "application/json",
        "Accept-Encoding": "gzip",
        "Customer-Ip": "203.0.113.10",
        "User-Agent": "TravelKitExpediaPythonStarter/1.0",
    }
    if extra:
        headers.update(extra)
    return headers


def confirm_live_write(action):
    if _IS_MOCK or os.getenv("TRAVELKIT_CONFIRM_LIVE_WRITE") == "yes":
        return
    if not sys.stdin.isatty():
        raise RuntimeError(
            f"Aborted before live write ({action}) in a non-interactive shell. "
            "Run in an interactive TTY to confirm or set TRAVELKIT_CONFIRM_LIVE_WRITE=yes."
        )
    answer = input(
        f'\nWARNING: About to execute LIVE {action} against {BASE_URL}.\nType "yes" to confirm (default: No): '
    )
    if answer.strip().lower() != "yes":
        raise RuntimeError(f"Aborted before live write ({action}): not confirmed.")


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
        raw_bytes = resp.read()
        if resp.headers.get("Content-Encoding", "").lower() == "gzip":
            raw_bytes = gzip.decompress(raw_bytes)
        raw = raw_bytes.decode()
        return resp.status, (json.loads(raw) if raw else None)


def run_expedia_booking_flow(http_json_fn=http_json, property_id=None):
    target_property_id = property_id or PROPERTY_ID
    # 1. Availability
    qs = urllib.parse.urlencode(
        {
            "checkin": "2027-06-10",
            "checkout": "2027-06-13",
            "currency": "EUR",
            "country_code": "TR",
            "language": "en-US",
            "occupancy": "2",
            "property_id": target_property_id,
            "sales_channel": "website",
            "sales_environment": "hotel_only",
        }
    )
    status, avail = http_json_fn("GET", f"/v3/properties/availability?{qs}")
    assert status == 200 and avail, "Expected available property"
    rates = avail[0]["rooms"][0]["rates"]
    rate = rates[1] if len(rates) > 1 else rates[0]
    pc_href = next(iter(rate["bed_groups"].values()))["links"]["price_check"]["href"]
    quoted_total = rate["occupancy_pricing"]["2"]["totals"]["inclusive"]["request_currency"]
    print("1. Availability total:", quoted_total)

    # 2. Price Check
    status, pc = http_json_fn("GET", pc_href)
    assert status == 200, f"Price Check failed with HTTP {status}"
    print("2. Price Check status:", pc["status"])
    if pc["status"] == "sold_out":
        print("   Room sold out before booking — exiting cleanly.")
        return {"status": "sold_out"}

    if pc["status"] == "price_changed":
        new_total = (
            pc.get("occupancy_pricing", {})
            .get("2", {})
            .get("totals", {})
            .get("inclusive", {})
            .get("request_currency")
        )
        accepted = os.environ.get("TRAVELKIT_ACCEPT_PRICE_CHANGE") == "yes"
        print(
            "   Price changed from",
            quoted_total,
            "to",
            new_total,
            "— explicitly re-confirmed via TRAVELKIT_ACCEPT_PRICE_CHANGE=yes."
            if accepted
            else "— reconfirmation required; halting booking without calling POST book.",
        )
        if not accepted:
            return {
                "status": "reconfirmation_required",
                "previous_total": quoted_total,
                "new_total": new_total,
            }

    # 3. Create Itinerary
    confirm_live_write("Expedia Rapid itinerary booking")
    status, booked = http_json_fn(
        "POST",
        pc["links"]["book"]["href"],
        body={
            "affiliate_reference_id": f"PY-STARTER-{int(time.time())}",
            "email": "developer@example.com",
            "phone": {"country_code": "90", "area_code": "212", "number": "5550101"},
            "rooms": [{"given_name": "Ada", "family_name": "Lovelace", "smoking": False}],
            "payments": [{"type": "affiliate_collect"}],
        },
    )
    assert status == 201
    print("3. Booked itinerary_id:", booked["itinerary_id"])

    # 4. Cancel
    confirm_live_write(f"Expedia Rapid itinerary cancellation ({booked['itinerary_id']})")
    status, _ = http_json_fn("DELETE", booked["links"]["cancel"]["href"])
    assert status == 204
    print("4. Canceled itinerary (204 No Content).")
    return {"status": "canceled", "itinerary_id": booked["itinerary_id"]}


def main():
    return run_expedia_booking_flow()


if __name__ == "__main__":
    main()
