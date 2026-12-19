import { createReadStream, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// MediaPipe chooses a SIMD or standard WASM runtime at run time. Serve the
// matching npm files locally, without checking two large binaries into git.
function visionRuntime(): Plugin {
  const root = path.resolve(__dirname, 'node_modules/@mediapipe/tasks-vision/wasm');
  const files = readdirSync(root).filter(name => /^vision_wasm_(nosimd_)?internal\.(js|wasm)$/.test(name));
  files.push('tasks.js');
  const source = (file: string) => file === 'tasks.js' ? path.resolve(root, '../vision_bundle.mjs') : path.join(root, file);
  return {
    name: 'vision-runtime',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split('?')[0];
        const file = files.find(name => url === server.config.base + 'vision/' + name);
        if (!file) return next();
        res.setHeader('Content-Type', file.endsWith('wasm') ? 'application/wasm' : 'application/javascript');
        createReadStream(source(file)).on('error', next).pipe(res);
      });
    },
    generateBundle() {
      for (const file of files) {
        this.emitFile({ type: 'asset', fileName: 'vision/' + file, source: readFileSync(source(file)) });
      }
    },
  };
}

export default defineConfig(({ command }) => ({
  // One build serves both the repository path and the custom domain root.
  base: command === 'build' ? './' : '/tree/',
  server: { port: 3000, host: '0.0.0.0' },
  plugins: [react(), visionRuntime()],
  build: {
    rollupOptions: {
      output: {
        // Cache Three.js separately from our scene and shader code.
        manualChunks(id) {
          if (id.includes('/node_modules/three/build/')) return 'three';
        },
      },
    },
  },
  resolve: { alias: { '@': path.resolve(__dirname, '.') } },
}));
