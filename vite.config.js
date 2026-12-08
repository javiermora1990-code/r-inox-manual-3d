import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths: the build works at any address
  // (GitHub Pages serves it under /<repo-name>/, Apps Script or a custom domain at the root)
  base: './',
  server: {
    port: 5173,
    open: false
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    // three.js alone is ~600 kB: expected for a 3D page, not a warning worth showing on every build
    chunkSizeWarningLimit: 900
  }
});
