import { existsSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Dev-only: serve the repo's `benchmarks/` directory at `/benchmarks`
 * so the browser harness can `fetch('/benchmarks/manifest.json')` and
 * load sample images directly. Never active in build/preview output.
 */
function serveBenchmarks(): Plugin {
  const base = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    'benchmarks',
  )
  const TYPES: Record<string, string> = {
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.bmp': 'image/bmp',
  }

  return {
    name: 'gambit:serve-benchmarks',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0]
        if (!url.startsWith('/benchmarks/')) {
          next()
          return
        }
        const rel = decodeURIComponent(url.slice('/benchmarks/'.length).replace(/\/+$/, ''))
        const file = path.normalize(path.join(base, rel))
        // Path traversal guard: resolved path must stay inside `base`.
        if (!file.startsWith(base + path.sep)) {
          res.statusCode = 403
          res.end('Forbidden')
          return
        }
        if (!existsSync(file)) {
          res.statusCode = 404
          res.end('Not found')
          return
        }
        stat(file)
          .then((info) => {
            if (!info.isFile()) {
              next()
              return
            }
            res.setHeader('Content-Type', TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream')
            res.setHeader('Cache-Control', 'no-store')
            return readFile(file).then((data) => {
              res.statusCode = 200
              res.end(data)
            })
          })
          .catch(() => next())
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), serveBenchmarks()],
  optimizeDeps: {
    exclude: ['onnxruntime-web'],
  },
  server: {
    headers: {
      // Required if onnxruntime-web uses SharedArrayBuffer / multi-threaded WASM
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
})
