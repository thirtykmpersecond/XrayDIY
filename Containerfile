FROM docker.io/library/node:22-bookworm-slim

WORKDIR /app

# 先装依赖，利用镜像层缓存
COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund

# 源码通过 bind mount 挂入，开发模式下镜像里的副本仅作兜底
COPY . .

EXPOSE 5173
CMD ["npm", "run", "dev"]
