import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'local-roster',
      apply: 'serve',
      configureServer(server) {
        const path = new URL('./local/roster.json', import.meta.url)
        server.middlewares.use('/local-roster.json', (_request, response) => {
          void stat(path).then(() => {
            response.setHeader('Content-Type', 'application/json; charset=utf-8')
            response.setHeader('Cache-Control', 'no-store')
            createReadStream(path).on('error', () => response.destroy()).pipe(response)
          }, () => {
            response.statusCode = 404
            response.end('Local roster unavailable')
          })
        })
      },
    },
  ],
  server: { host: '127.0.0.1', fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/local/**'] } },
})
