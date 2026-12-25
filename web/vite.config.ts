import { execSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { brotliCompress, constants } from 'node:zlib'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// The one place the version is written is the server project.
const version = readFileSync(new URL('../src/VeyraLabs.Api/VeyraLabs.Api.csproj', import.meta.url), 'utf8').match(/<Version>(.*?)<\/Version>/)![1]
// Which copy of the source this was built from, so that two running side by side can be told apart.
const folder = fileURLToPath(new URL('..', import.meta.url)).split(/[\\/]/).filter(Boolean).pop()!
const commit = (() => { try { return execSync('git rev-parse --short HEAD', { cwd: fileURLToPath(new URL('.', import.meta.url)), stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch { return '' } })()
// An unreleased version listens on its own port (TestBuild.cs).
const backend = process.env.VEYRALABS_BACKEND ?? `http://localhost:${version.includes('-') ? 5190 : 5180}`

// The physics package carries its WebAssembly as text inside its script, and ships the same bytes as a file beside
// it. The built app loads the file: 0.3 MB less to carry, and the browser compiles it as it arrives.
function physicsFile(): Plugin {
  const inline = /[\w$]+\.toByteArray\("AGFzbQ[A-Za-z0-9+/=]+"\)\.buffer/
  return {
    name: 'physics-file',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (!id.replaceAll('\\', '/').endsWith('/rapier3d-compat/dist/rapier.mjs')) return
      if (!inline.test(code)) this.error('The physics package no longer matches: see physicsFile in vite.config.ts.')
      return { code: code.replace(inline, "new URL('./rapier_wasm3d_bg.wasm', import.meta.url)"), map: null }
    },
  }
}

// The one-file program carries these copies in place of the originals (VeyraLabs.Api.csproj, SingleFile.cs).
function brotli(): Plugin {
  let out = ''
  return {
    name: 'brotli',
    apply: 'build',
    configResolved: (c) => { out = resolve(c.root, c.build.outDir) },
    closeBundle: async () => {
      const compress = promisify(brotliCompress)
      const files = readdirSync(out, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(js|css|html|svg|md|wasm)$/.test(f))
      await Promise.all(files.map(async (f) => {
        const file = join(out, f)
        writeFileSync(file + '.br', await compress(readFileSync(file), { params: { [constants.BROTLI_PARAM_SIZE_HINT]: statSync(file).size } }))
      }))
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), physicsFile(), brotli()],
  // Lets a page tell whether the running server started before the page was built.
  define: { __BUILT__: Date.now(), __VERSION__: JSON.stringify(version), __COPY__: JSON.stringify(commit ? `${folder} · ${commit}` : folder) },
  // The Host header is left as the browser sent it, so the backend's same-origin check still holds.
  server: { port: 5173, proxy: { '/api': process.env.VEYRALABS_BACKEND ? { target: backend } : backend, '/hubs': { target: backend, ws: true } } },
  build: { outDir: '../src/VeyraLabs.Api/wwwroot', rollupOptions: { input: process.env.DESKTOP_PAGE ? ['index.html', 'desktop.html'] : 'index.html' }, license: { fileName: 'third-party-licenses.md' }, emptyOutDir: true, chunkSizeWarningLimit: 1000 },
})
