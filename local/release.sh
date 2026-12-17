#!/usr/bin/env bash
# Run from the repository root after npm ci. No token or publication step here.
set -euo pipefail
tag="v$(node -p "require('./package.json').version")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
node_file=node-v24.24.0-win-x64.zip
node_zip="${MIMIC_NODE_ZIP:-$work/$node_file}"
if [[ -z "${MIMIC_NODE_ZIP:-}" ]]; then
  curl --fail --location --retry 3 --output "$node_zip" "https://nodejs.org/dist/v24.24.0/$node_file"
fi
echo "97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc  $node_zip" | sha256sum -c -
unzip -jq "$node_zip" '*/node.exe' 'node-v24.24.0-win-x64/LICENSE' -d "$work/runtime"
npm test
npm run test:e2e
npm run preview:offline
node local/tests/offline.mjs
MIMIC_NODE_DIR="$work/runtime" MIMIC_PACKAGE_DIR="$work/Mimic" npm run pack:win
archive="Mimic-$tag-Windows-x64.zip"
preview="Mimic-$tag-previa.html"
(cd "$work" && zip -qXr "$archive" Mimic)
unzip -tq "$work/$archive"
mv "$work/$archive" portable/
cp portable/Mimic-previa.html "portable/$preview"
(cd portable && sha256sum "$archive" "$preview" > SHA256SUMS.txt && sha256sum -c SHA256SUMS.txt)
