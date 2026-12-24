// The office alone, with no server behind it, for measuring. Served by `npx vite` at /bench/night.html.
import '../src/index.css'
import { realMachines } from '../src/night/rackList'
import { createNightScene } from '../src/night/scene'

const scene = createNightScene(document.getElementById('host')!, {
  healthy: Object.fromEntries(realMachines.map((m, i) => [m.name, i > 0])),
  still: false,
  quality: (new URLSearchParams(location.search).get('q') ?? 'high') as 'high',
  onStats: () => {}, onStruggle: () => {}, onLook: () => {}, onLost: () => {}, onDismiss: () => {},
  onSelect: () => {}, onOpen: () => {}, onHover: () => {}, onLabel: () => {},
})
const view = new URLSearchParams(location.search).get('view')
if (view) scene.view(view)
Object.assign(window, { scene })
