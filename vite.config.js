import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { resolve } from 'node:path'
import { createAuthMiddleware } from './server/auth.js'

function localAuth() {
  function configure(server) {
    server.middlewares.use(createAuthMiddleware({
      directory: resolve(server.config.root, '.first-accounts'),
      secureCookies: Boolean(server.config.server.https),
    }))
  }

  return { name: 'first-accounts-auth', configureServer: configure, configurePreviewServer: configure }
}

export default defineConfig({
  plugins: [react(), tailwind(), localAuth()],
  server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.first-accounts/**'] } },
})
