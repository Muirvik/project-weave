import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const backendTarget = process.env.WEAVE_SERVER_URL || 'http://127.0.0.1:8790';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: backendTarget, changeOrigin: true },
      '/files': { target: backendTarget, changeOrigin: true },
      '/emoji': { target: backendTarget, changeOrigin: true },
      '/tiles': { target: backendTarget, changeOrigin: true },
      '/hooks': { target: backendTarget, changeOrigin: true },
      '/ws': {
        target: backendTarget,
        ws: true,
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('proxyReqWs', (proxyReq) => {
            proxyReq.removeHeader('origin');
          });
        },
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
