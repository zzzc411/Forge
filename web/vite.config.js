import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 后端地址可通过环境变量覆盖（E2E 测试用 4100，开发默认 4000）
const API_TARGET = process.env.FORGE_API_TARGET || 'http://localhost:4000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: false,
    proxy: {
      '/api': {
        target: API_TARGET,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
