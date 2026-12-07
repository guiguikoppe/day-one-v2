import { defineConfig } from 'vite';

// base './' => caminhos relativos: funciona em localhost, na Vercel e em qualquer subpasta.
export default defineConfig({
  base: './',
  server: { port: 5173, host: true },
  build: {
    outDir: 'dist',
    assetsDir: 'bundle',
    chunkSizeWarningLimit: 1800,
    rollupOptions: {
      output: { manualChunks: { phaser: ['phaser'] } }
    }
  }
});
