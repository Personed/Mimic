#!/usr/bin/env bash
# Run from the repository root using Node 26.15.1 after npm ci.
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
node_file=node-v26.15.1-win-x64.zip
node_zip="${MIMIC_NODE_ZIP:-$work/$node_file}"
if [[ -z "${MIMIC_NODE_ZIP:-}" ]]; then
  curl --fail --location --retry 3 --output "$node_zip" "https://nodejs.org/dist/v26.15.1/$node_file"
fi
echo "d2547f11d5f9b9d227c73ae32ce7c47ea9acfdf1fe77421268909c5e0c37de1e  $node_zip" | sha256sum -c -
unzip -jq "$node_zip" 'node-v26.15.1-win-x64/node.exe' 'node-v26.15.1-win-x64/LICENSE' -d "$work/runtime"
npm test
npm run test:e2e
MIMIC_NODE_DIR="$work/runtime" node local/portable.mjs
sha256sum portable/Mimic.exe
