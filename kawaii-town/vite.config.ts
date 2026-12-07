import { defineConfig } from 'vite';
// Relative base so the build can be served from any sub-path (GitHub Pages, artifact hosting, etc.).
export default defineConfig({ base: './', build: { outDir: 'dist', assetsInlineLimit: 0 } });
