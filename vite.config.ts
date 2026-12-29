/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/ctl-board/',
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // The PDF.js worker ships as .mjs; nginx on the server may not know that type and would
        // send it as a download, which stops the original pages from opening. Name it .js.
        assetFileNames: (a) =>
          a.names?.[0]?.endsWith('.mjs')
            ? 'assets/[name]-[hash].js'
            : 'assets/[name]-[hash][extname]',
      },
    },
  },
  server: {
    proxy: {
      '/ctl-board-api': {
        target: 'http://localhost:8000',
        rewrite: (p) => p.replace(/^\/ctl-board-api/, ''),
      },
      '/api': {
        target: 'http://localhost:8000',
        rewrite: (p) => p.replace(/^\/api/, ''),
      },
    },
  },
  test: { environment: 'jsdom', setupFiles: './src/setupTests.ts', globals: true },
})
