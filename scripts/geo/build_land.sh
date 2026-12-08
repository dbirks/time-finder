#!/usr/bin/env bash
# Build packages/geo/data/land-110m.json (TopoJSON) from Natural Earth 1:110m land.
#
# Source: https://naciscdn.org/naturalearth/110m/physical/ne_110m_land.zip (public domain)
# Expected in the gitignored cache dir: scripts/geo/.cache/ne_110m_land.zip
#   Download with:
#     curl -fL -o scripts/geo/.cache/ne_110m_land.zip \
#       https://naciscdn.org/naturalearth/110m/physical/ne_110m_land.zip
#
# Conversion: mapshaper via pnpm pnpmx (no repo dependency). mapshaper 0.8.21
# cannot read the .zip directly, so the .shp is extracted to a temp dir first:
#   pnpx -y mapshaper ne_110m_land.shp -simplify 30% keep-shapes \
#     -o packages/geo/data/land-110m.json format=topojson quantization=1e5
#
# Usage:  scripts/geo/build_land.sh
set -euo pipefail

cd "$(dirname "$0")/../.."
CACHE=scripts/geo/.cache/ne_110m_land.zip
OUT=packages/geo/data/land-110m.json
META=packages/geo/data/meta.json

if [[ ! -f "$CACHE" ]]; then
  echo "build_land: missing $CACHE; download it first (see scripts/geo/README.md)" >&2
  exit 1
fi
mkdir -p packages/geo/data

MAPSHAPE_VERSION="$(pnpx -y mapshaper --version | head -n1 | tr -d '[:space:]')"
echo "mapshaper version: $MAPSHAPE_VERSION"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
python3 -c "import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])" "$CACHE" "$TMP"

pnpx -y mapshaper "$TMP/ne_110m_land.shp" \
  -simplify 30% keep-shapes \
  -o "$OUT" format=topojson quantization=1e5

# Record provenance in meta.json (preserve other sections, e.g. "cities").
python3 - "$CACHE" "$META" "$MAPSHAPE_VERSION" <<'PY'
import datetime, hashlib, json, os, sys
cache, meta_path, version = sys.argv[1], sys.argv[2], sys.argv[3]
h = hashlib.sha256()
with open(cache, "rb") as f:
    for chunk in iter(lambda: f.read(1 << 20), b""):
        h.update(chunk)
meta = json.loads(open(meta_path, encoding="utf-8").read()) if os.path.exists(meta_path) else {}
meta["land"] = {
    "source": "Natural Earth 1:110m physical land",
    "url": "https://naciscdn.org/naturalearth/110m/physical/ne_110m_land.zip",
    "license": "Public domain",
    "scale": "110m",
    "tool": f"mapshaper {version} (simplify 30% keep-shapes, topojson quantization=1e5)",
    "downloaded": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d"),
    "sha256": h.hexdigest(),
}
with open(meta_path, "w", encoding="utf-8") as f:
    json.dump(meta, f, ensure_ascii=False, indent=2)
    f.write("\n")
print("updated", meta_path)
PY

echo "bytes:  $(wc -c < "$OUT")"
echo "gzip:   $(gzip -9 -c "$OUT" | wc -c)"
