#!/usr/bin/env bash
# 在容器内执行生产构建，产物输出到 ./dist（纯静态文件，零后端）
set -euo pipefail
cd "$(dirname "$0")"

IMAGE=localhost/xray-diy:dev
VOLUME=xray-diy-node-modules

if ! sudo podman image exists "$IMAGE"; then
  sudo podman build -t "$IMAGE" -f Containerfile .
fi

sudo podman run --rm \
  -v "$PWD":/app:Z \
  -v "$VOLUME":/app/node_modules \
  "$IMAGE" npm run build

echo ">> 构建完成，静态产物位于 dist/"
echo ">> 本地预览: python3 -m http.server -d dist 8080"
