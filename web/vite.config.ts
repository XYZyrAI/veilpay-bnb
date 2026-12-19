import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Note on WASM / Worker bundling:
// - @nymproject/mix-fetch@3.1.2 bundles @nymproject/smolmix-wasm inside its own Web Worker
//   and is dynamically imported at runtime (lazy chunk) so initial page load stays fast.
// - @zama-fhe/sdk@3.9.2 ships its own encrypt.worker.js and WASM assets, also dynamically imported.
// - Cross-Origin-Opener-Policy + Cross-Origin-Embedder-Policy (credentialless) enable
//   crossOriginIsolated / SharedArrayBuffer for multi-threaded WASM when supported while
//   allowing Google Fonts stylesheets to load gracefully.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  optimizeDeps: {
    exclude: ['@nymproject/mix-fetch', '@nymproject/mix-tunnel'],
  },
  worker: {
    format: 'es',
  },
  server: {
    port: 5173,
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'credentialless',
    },
  },
  preview: {
    port: 4173,
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'credentialless',
    },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 3500,
  },
});
