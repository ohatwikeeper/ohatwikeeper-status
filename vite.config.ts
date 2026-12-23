import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

export default defineConfig({
  define: {
    __SERVICE_NAMES__: JSON.stringify(Object.fromEntries(
      (JSON.parse(readFileSync('server/services.json', 'utf8')) as { id: string; nameJa: string }[]).map((s) => [s.id, s.nameJa]))),
    __BUILD_ID__: JSON.stringify(process.env.BUILD_ID ?? 'dev'),
  },
  root: 'web',
  plugins: [react(), tailwind()],
  build: { outDir: '../dist', emptyOutDir: true },
  server: { port: 5180, proxy: { '/api': 'http://localhost:3120' } },
})
