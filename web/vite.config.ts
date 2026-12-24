import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The one place the version is written is the server project.
const version = readFileSync(new URL('../src/VeyraLabs.Api/VeyraLabs.Api.csproj', import.meta.url), 'utf8').match(/<Version>(.*?)<\/Version>/)![1]
// An unreleased version listens on its own port (TestBuild.cs).
const backend = process.env.VEYRALABS_BACKEND ?? `http://localhost:${version.includes('-') ? 5190 : 5180}`

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Lets a page tell whether the running server started before the page was built.
  define: { __BUILT__: Date.now(), __VERSION__: JSON.stringify(version) },
  // The Host header is left as the browser sent it, so the backend's same-origin check still holds.
  server: { port: 5173, proxy: { '/api': process.env.VEYRALABS_BACKEND ? { target: backend } : backend, '/hubs': { target: backend, ws: true } } },
  build: { outDir: '../src/VeyraLabs.Api/wwwroot', license: { fileName: 'third-party-licenses.md' }, emptyOutDir: true, chunkSizeWarningLimit: 1000 },
})
