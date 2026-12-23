import { defineConfig } from 'vite'
import { cpSync, writeFileSync } from 'node:fs'
import { notices } from './scripts/notices.mjs'
export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'local-pdf-resources',
      closeBundle() {
        writeFileSync('dist/.nojekyll', '')
        writeFileSync('dist/THIRD_PARTY_NOTICES.txt', notices)
        for (const dir of ['cmaps', 'standard_fonts'])
          cpSync('node_modules/pdfjs-dist/' + dir, 'dist/' + dir, { recursive: true })
      },
    },
  ],
  server: { proxy: { '/api': 'http://127.0.0.1:4178' } },
  build: { chunkSizeWarningLimit: 800 },
})
