#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
out=${1:-/tmp/learn-linux.tar.gz}
tar -czf "$out" --transform 's,^,learn/,' LICENSE hooks/plan.ts hooks/format.ts workspace/*.mjs workspace/package.json workspace/recall.js workspace/linux/*.sh workspace/linux/*.py workspace/linux/learn.svg workspace/ui workspace/adapters workspace/node_modules/yaml workspace/README.md
echo "$out"
