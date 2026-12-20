/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { localAdminPlugin } from './vite-plugins/local-admin.ts'
import { storePlugin } from './vite-plugins/store-plugin.ts'

// GitHub Pages serves a project site from /<repo-name>/.
// The deploy workflow sets BASE_PATH automatically from the repository name.
// Locally it defaults to "/".
function normalizeBase(value: string | undefined): string {
  if (!value || value === '/') return '/'
  return `/${value.replace(/^\/+|\/+$/g, '')}/`
}

export default defineConfig({
  base: normalizeBase(process.env.BASE_PATH),
  plugins: [react(), tailwindcss(), storePlugin(), localAdminPlugin()],
  build: {
    // The main chunk is mostly React (~65 KB gzipped). Admin pages are split out.
    chunkSizeWarningLimit: 800,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
})
