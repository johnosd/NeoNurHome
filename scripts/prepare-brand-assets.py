"""Reproduce optimized assets from the supplied kit, never generate institutional media.

Run: uv run --with fonttools --with brotli --with pillow scripts/prepare-brand-assets.py
"""

import base64
import hashlib
import io
import json
import re
from pathlib import Path
from urllib.request import urlopen

from fontTools import subset
from fontTools.ttLib import TTFont
from PIL import Image
from PIL.PngImagePlugin import PngInfo

ROOT = Path(__file__).resolve().parent.parent
reference = ROOT / ".docs/design-system/wireframes/wireframes-casa-belotti-v2.html"
fonts = ROOT / "frontend/public/fonts"
brand = ROOT / "frontend/public/brand"
fonts.mkdir(parents=True, exist_ok=True)
brand.mkdir(parents=True, exist_ok=True)
manifest = []
for block in re.findall(r"@font-face\{[^}]+\}", reference.read_text(encoding="utf-8")):
    family = re.search(r"font-family:[\"']?([^;\"']+)", block)[1].lower()
    weight = re.search(r"font-weight:(\d+)", block)[1]
    data = base64.b64decode(re.search(r"base64,([^\"\)]+)", block)[1])
    font = TTFont(io.BytesIO(data))
    options = subset.Options()
    options.flavor = "woff2"
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(unicodes=list(range(0x250)) + list(range(0x2000, 0x2070)) + [0x2191, 0x2192, 0x2193, 0x2197])
    subsetter.subset(font)
    font.flavor = "woff2"
    output = fonts / f"{family}-{weight}.woff2"
    font.save(output)
    manifest.append({"file": str(output.relative_to(ROOT)), "origin": str(reference.relative_to(ROOT)), "sha256": hashlib.sha256(output.read_bytes()).hexdigest()})
    old = fonts / f"{family}-{weight}.woff"
    if old.is_file():
        old.unlink()  # Only the temporary extracted file with this exact generated name.
licenses = []
for family in ("fraunces", "inter"):
    url = f"https://raw.githubusercontent.com/google/fonts/main/ofl/{family}/OFL.txt"
    licenses.append(f"{family.upper()} — {url}\n\n" + urlopen(url, timeout=30).read().decode("utf-8"))
(fonts / "OFL.txt").write_text("\n\n".join(licenses), encoding="utf-8")
kit = ROOT / ".docs/design-system/logo/novo"
for original, name, size in [
    ("belotti-logo-colorido-transparente.png", "belotti-colorido.png", (510, 180)),
    ("belotti-logo-branco-transparente.png", "belotti-branco.png", (510, 180)),
    ("belotti-simbolo-branco-transparente.png", "belotti-simbolo.png", (560, 560)),
]:
    image = Image.open(kit / original)
    image.thumbnail(size, Image.Resampling.LANCZOS)
    metadata = PngInfo()
    metadata.add_text("impeccable:prompt", f"Origin: supplied kit .docs/design-system/logo/novo/{original}; optimized copy for the approved institutional identity, no generated imagery.")
    image.save(brand / name, optimize=True, pnginfo=metadata)
    manifest.append({"file": f"frontend/public/brand/{name}", "origin": str((kit / original).relative_to(ROOT)), "sha256": hashlib.sha256((brand / name).read_bytes()).hexdigest()})
(ROOT / ".sdd/specs/001-landing-institucional/assets-provenance.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print("Optimized brand assets and fonts prepared from supplied references.")
