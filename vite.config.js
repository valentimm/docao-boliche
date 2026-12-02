import { defineConfig } from 'vite';
export default defineConfig({
  build: {
    target: 'es2020',
    assetsInlineLimit: 100000000,
    rollupOptions: { output: { entryFileNames: 'app.js', inlineDynamicImports: true } },
  },
});
