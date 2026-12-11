import { defineConfig, loadEnv } from 'vite'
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

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd())
  const baseURL = env.VITE_API_BASE_URL?.trim()
  const upstream = baseURL && env.VITE_API_DEV_PROXY === 'true' ? new URL(baseURL) : null

  return {
    plugins: [react(), tailwind(), !baseURL && localAuth()],
    server: {
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.first-accounts/**'] },
      proxy: upstream ? {
        '/api': {
          target: upstream.origin,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api(?=\/|$)/, upstream.pathname.replace(/\/+$/, '')),
          configure(proxy) {
            proxy.on('proxyReq', (outgoing, incoming) => {
              const origin = incoming.headers.origin
              const localHost = incoming.headers.host
              if (origin === 'http://' + localHost || origin === 'https://' + localHost) {
                outgoing.setHeader('Origin', upstream.origin)
              }
            })
          },
        },
      } : undefined,
    },
  }
})
