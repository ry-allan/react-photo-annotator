#!/usr/bin/env sh
set -eu

installer=$(mktemp)
trap 'rm -f "$installer"' EXIT HUP INT TERM
curl --fail --silent --show-error --location \
    https://github.com/AikidoSec/safe-chain/releases/download/1.5.32/install-safe-chain.sh \
    --output "$installer"
echo "9da16bee83aa9210d96f6dd3f85e7580ff1315ac2445c74a0839b2b8fe56ba29  $installer" | sha256sum -c -
sh "$installer" --ci
