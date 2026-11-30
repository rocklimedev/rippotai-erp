import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const pathFromConfig = (path) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  plugins: [react()],
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  resolve: { alias: { '@': pathFromConfig('./src') } },
  build: {
    outDir: pathFromConfig('../backend/generated/document-pdf'),
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: {
      entry: pathFromConfig('./src/components/print-document/pdf-renderer.jsx'),
      name: 'DocumentPdf',
      formats: ['iife'],
      fileName: () => 'renderer.js',
      cssFileName: 'renderer',
    },
  },
});
