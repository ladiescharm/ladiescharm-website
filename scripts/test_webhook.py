import json
import urllib.error
import urllib.request

URL = "http://localhost:3000/api/webhook/whatsapp"
SECRET = None  # set your webhook secret here if you have one

PAYLOAD = \
""

def post(payload_json: str) -> None:
    payload = json.loads(payload_json)
    url = f"{URL}?secret={SECRET}" if SECRET else URL
    headers = {"Content-Type": "application/json"}
    if SECRET:
        headers["x-webhook-secret"] = SECRET

    req = urllib.request.Request(
        url, data=json.dumps(payload).encode(), headers=headers, method="POST"
    )
    try:
        with urllib.request.urlopen(req, timeout=90) as res:
            print(f"→ {res.status} {res.read().decode()}")
    except urllib.error.HTTPError as e:
        print(f"→ HTTP {e.code}: {e.read().decode()[:500]}")


if __name__ == "__main__":
    post(PAYLOAD)