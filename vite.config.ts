import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 容器内运行，监听所有网卡；bind mount 下开启 polling 保证 HMR 可靠
export default defineConfig({
  // 相对路径，保证产物可部署在 GitHub Pages 子路径或任意静态目录下
  base: './',
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    allowedHosts: true,
    watch: {
      usePolling: true,
      interval: 1000,
    },
  },
});
