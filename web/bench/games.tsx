// The games alone, in a window of a given size: /bench/games.html?game=sectors&w=540&h=520&dark&min
import { createRoot } from 'react-dom/client'
import { useState } from 'react'
import Cable from '../src/games/cable/Cable'
import Sectors from '../src/games/sectors/Sectors'

const asked = new URLSearchParams(location.search)
const light = { '--face': '#f7f9f8', '--face-alt': '#eaefee', '--face-line': '#d3dcda', '--ink-face': '#1a2422', '--dim-face': '#5b6a68', '--accent': '#2f7f73', '--accent-soft': '#d5e9e4', '--field': '#fff' }
const dark = { ...light, '--face': '#20282b', '--face-alt': '#283235', '--face-line': '#3b474a', '--ink-face': '#e8eeed', '--dim-face': '#9fb0ae', '--accent-soft': '#26443f', '--field': '#161d1f' }

function Bench() {
  const [away, setAway] = useState(false)
  return (
    <div style={{ ...(asked.has('dark') ? dark : light), padding: 16, fontFamily: 'system-ui, sans-serif' }}>
      <button type="button" onClick={() => setAway(!away)}>{away ? 'Restore' : 'Minimize'}</button>
      <div inert={away} style={{ visibility: away ? 'hidden' : undefined, display: 'flex', flexDirection: 'column', width: Number(asked.get('w') ?? 540), height: Number(asked.get('h') ?? 520), marginTop: 8, padding: 12, border: '1px solid var(--face-line)', borderRadius: 8, background: 'var(--face)' }}>
        {asked.get('game') === 'cable' ? <Cable id="bench" /> : <Sectors id="bench" />}
      </div>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<Bench />)
