"""Small test: two pictures from Cloudflare Workers AI (flux-2-klein-4b), saved in design/flow/.

    python tools/test_cloudflare.py

Asks for the account ID and the API token. The token stays hidden and is not saved.
"""
import base64
import getpass
import io
import json
import os
import pathlib
import time
import urllib.error
import urllib.request
import uuid

from PIL import Image

FLOW = pathlib.Path(__file__).resolve().parent.parent / "design" / "flow"
API = "https://api.cloudflare.com/client/v4/accounts/{}/ai/run/@cf/black-forest-labs/flux-2-klein-4b"
SEAFRONT = (
    "Hand-painted watercolour storybook illustration, soft paper texture, muted limited colours, Edwardian English "
    "seaside, no text, no border. A calm sea-front in afternoon sun, seen straight on. The upper half is plain empty "
    "cream sky (#f3ecda to #efe2c2) with nothing in it. Just below the middle, pale sage hills (#a9bfae) and a soft "
    "orange sun (#f2a93b) low on the horizon, right of centre. Then a grey-green sea (#6f9e95). A few small Victorian "
    "seaside houses (#3e6658) with cream windows at the left. The bottom eighth is a flat, level, dark green path "
    "(#26453b) across the whole width. No people, no animals, no boats, no birds."
)
WALK = (
    "The same man as the reference image: same face, hat, cassock, umbrella, size, painting style and flat plain "
    "magenta (#ff00ff) background. Side view facing right, walking: right leg forward, heel touching the ground. "
    "Feet at the bottom edge."
)


def small_png(path):
    """The reference picture, made smaller: Cloudflare wants it under 512x512."""
    img = Image.open(path).convert("RGB")
    img.thumbnail((504, 504))
    out = io.BytesIO()
    img.save(out, "PNG")
    return out.getvalue()


def form(fields, picture):
    """The multipart body and its content type."""
    mark = uuid.uuid4().hex
    body = b""
    for name, value in fields.items():
        body += f'--{mark}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode()
    if picture:
        body += (f'--{mark}\r\nContent-Disposition: form-data; name="input_image_0"; filename="ref.png"\r\n'
                 "Content-Type: image/png\r\n\r\n").encode() + picture + b"\r\n"
    return body + f"--{mark}--\r\n".encode(), f"multipart/form-data; boundary={mark}"


def make(url, token, name, prompt, width, height, picture=None):
    body, kind = form({"prompt": prompt, "width": width, "height": height}, picture)
    request = urllib.request.Request(url, body, {"Authorization": f"Bearer {token}", "Content-Type": kind})
    start = time.time()
    try:
        with urllib.request.urlopen(request, timeout=180) as reply:
            data = json.load(reply)
    except urllib.error.HTTPError as error:
        raise SystemExit(f"{name}: error {error.code}\n{error.read().decode(errors='replace')[:800]}")
    img = Image.open(io.BytesIO(base64.b64decode(data["result"]["image"])))
    img.save(FLOW / f"{name}.png")
    print(f"{name}.png  {img.width}x{img.height}  {time.time() - start:.1f} s")


def main():
    account = os.environ.get("CLOUDFLARE_ACCOUNT_ID") or input("Account ID: ").strip()
    token = os.environ.get("CLOUDFLARE_API_TOKEN") or getpass.getpass("API token (hidden): ").strip()
    url = API.format(account)
    make(url, token, "cloudflare-seafront", SEAFRONT, 1920, 1080)
    make(url, token, "cloudflare-walk", WALK, 768, 1344, small_png(FLOW / "brown-stand.png"))


if __name__ == "__main__":
    main()
