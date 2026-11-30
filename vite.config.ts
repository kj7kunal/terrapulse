import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// Local dev bridge: serves api/<name>.ts Web-standard handlers (export GET(request): Response)
// at /api/<name>, the same way Vercel Functions do in production.
function apiDev(): Plugin {
  return {
    name: 'terrapulse-api-dev',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next()
        try {
          const url = new URL(req.url, 'http://localhost')
          const name = url.pathname.replace(/^\/api\//, '').replace(/\/$/, '')
          const mod = await server.ssrLoadModule(`/api/${name}.ts`)
          const handler = mod[req.method ?? 'GET']
          if (typeof handler !== 'function') { res.statusCode = 405; res.end(); return }
          const response: Response = await handler(new Request(url, { method: req.method }))
          res.statusCode = response.status
          response.headers.forEach((v, k) => res.setHeader(k, v))
          res.end(Buffer.from(await response.arrayBuffer()))
        } catch (e) {
          server.ssrFixStacktrace(e as Error)
          next(e)
        }
      })
    },
  }
}

export default defineConfig({ plugins: [react(), apiDev()] })
