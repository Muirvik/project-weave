import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const backendTarget = process.env.WEAVE_SERVER_URL || 'http://127.0.0.1:8790';

/** Keeps public/weft.js in sync with the single source design/weft.js during dev and build. */
function copyWeftPlugin(): Plugin {
  const sync = () => {
    const src = path.resolve(__dirname, '../design/weft.js');
    const dst = path.resolve(__dirname, 'public/weft.js');
    if (!fs.existsSync(src)) return;
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    if (!fs.existsSync(dst) || !fs.readFileSync(src).equals(fs.readFileSync(dst))) {
      fs.copyFileSync(src, dst);
    }
  };
  return {
    name: 'weave-copy-weft',
    buildStart: sync,
    configureServer: sync,
  };
}

export default defineConfig({
  plugins: [copyWeftPlugin(), react()],
  server: {
    port: 5173,
    fs: {
      allow: [path.resolve(__dirname, '..')],
    },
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
