#!/usr/bin/env bash
# 启动开发容器（首次会自动构建镜像）
set -euo pipefail
cd "$(dirname "$0")"

IMAGE=localhost/xray-diy:dev
CONTAINER=xray-diy
VOLUME=xray-diy-node-modules
PORT="${1:-5173}"

if ! sudo podman image exists "$IMAGE"; then
  echo ">> 首次运行，构建镜像..."
  sudo podman build -t "$IMAGE" -f Containerfile .
fi

if sudo podman container exists "$CONTAINER"; then
  echo ">> 已存在旧容器，删除重建"
  sudo podman rm -f "$CONTAINER" >/dev/null
fi

sudo podman run -d --name "$CONTAINER" \
  -p "$PORT":5173 \
  -v "$PWD":/app:Z \
  -v "$VOLUME":/app/node_modules \
  "$IMAGE"

echo ">> 容器已启动，等待 Vite..."
sleep 3
sudo podman logs "$CONTAINER"
echo
echo "浏览器访问:  http://<本机IP>:$PORT"
