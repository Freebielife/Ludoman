"""Embed the snapshot, artwork, styles and scripts in the upload-ready HTML."""
import base64
import hashlib
import json
from pathlib import Path
from scripts.icon_pack import embedded_script
from scripts.snapshot_codec import encode, decode
from scripts.offline_snapshot import fit_snapshot
from scripts.client_snapshot import write_client_snapshot
from scripts.prepare_v2_snapshot import prepare

root = Path(__file__).resolve().parent
data = root / "data/snapshot.json"
snapshot = prepare(root, json.loads(data.read_text()))
web = root / "web"
template = (web / "page.html").read_text()
template = template.replace("/*ICONS*/", embedded_script())
for marker, filename in (
    ("/*LOADER*/", "snapshot-loader.js"), ("/*MARKET_CAP*/", "market-cap.js"),
    ("/*STYLE*/", "style.css"), ("/*APP*/", "app.js"),
):
    template = template.replace(marker, (web / filename).read_text() + (
        "\n" + (web / "telegram-taste.css").read_text()
        if filename == "style.css" else ""
    ))
art = base64.b64encode((web / "ludoman.webp").read_bytes()).decode("ascii")
template = template.replace("__LUDOMAN_ART__", "data:image/webp;base64," + art)
for key in ("staking", "vnuk", "joystick", "phoenix", "blue", "arni"):
    icon = base64.b64encode((root / "web" / f"badge-{key}.webp").read_bytes()).decode("ascii")
    template = template.replace(f"__BADGE_{key.upper()}__", "data:image/webp;base64," + icon)
backdrop = base64.b64encode((web / "observatory-bg.webp").read_bytes()).decode("ascii")
template = template.replace("__OBSERVATORY_BG__", "data:image/webp;base64," + backdrop)
graphics = []
for folder, prefix in (("flags", "flag"), ("old-icons", "old")):
    for path in sorted((root / "assets" / folder).glob("*.webp")):
        graphics.append(f'--{prefix}-{path.stem}:url("data:image/webp;base64,{base64.b64encode(path.read_bytes()).decode()}");')
template = template.replace("/*V2_GRAPHICS*/", ":root{" + "".join(graphics) + "}")
build_id = hashlib.sha256((template + encode(snapshot)).encode()).hexdigest()[:10]
template = template.replace("__BUILD_ID__", build_id)
limit = 2_500_000
budget = limit - len(template.replace("__SNAPSHOT__", "").encode())
view, embedded = fit_snapshot(snapshot, budget, encode)
assert decode(embedded) == view
result = template.replace("__SNAPSHOT__", embedded)
assert len(result.encode()) <= limit
temporary = root / "index.html.tmp"
temporary.write_text(result)
temporary.replace(root / "index.html")

write_client_snapshot(root, snapshot)
