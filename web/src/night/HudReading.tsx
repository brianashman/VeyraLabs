import { useEffect, useRef, useState } from 'react'
import { request } from '../lib/api'
import { cn } from '../components/ui'
import type { Server } from './useServer'

type Reading = { label: string; value: string; percent?: number; tone: 'good' | 'warn' | 'quiet' }

/** Only what the server's own screens already say: how full its fullest volume is, or what state its services are in. */
function read(server: Server, output: string): Reading {
  if (server.name === 'db-01') {
    const full = Math.max(-1, ...[...output.matchAll(/(\d+)%/g)].map((m) => Number(m[1])))
    return full < 0 ? silent : { label: 'Fullest volume', value: `${full}%`, percent: full, tone: full >= 90 ? 'warn' : 'good' }
  }
  if (server.real.unit) {
    const state = /Active: (\w+)/.exec(output)?.[1]
    return !state ? silent : { label: server.real.unit, value: state === 'active' ? 'running' : state === 'failed' ? 'failed' : 'stopped', tone: state === 'active' ? 'good' : 'warn' }
  }
  const failed = output.split('\n').filter((line) => /\bfailed\b/.test(line)).length
  return { label: 'Failed services', value: String(failed), tone: failed ? 'warn' : 'good' }
}
const silent: Reading = { label: 'Monitoring', value: 'no reading', tone: 'quiet' }

/** A live dial for the server of the ticket, read every few seconds while it is on screen. */
export default function HudReading({ server, live }: { server: Server; live: boolean }) {
  const [found, setFound] = useState<{ name: string; reading: Reading }>()
  const id = server.attempt?.id
  const latest = useRef(server)
  latest.current = server
  useEffect(() => {
    if (!live || !id) return
    let gone = false, timer = 0
    const ask = () => {
      const { name, real } = latest.current
      const view = name === 'db-01' ? 'disk' : 'status'
      request<{ output: string }>(`/api/attempts/${id}/look/${view}?unit=${encodeURIComponent(real.unit)}`)
        .then((r) => read(latest.current, r.output), () => silent)
        .then((reading) => {
          if (gone) return
          setFound({ name, reading })
          timer = window.setTimeout(ask, 3000)
        })
    }
    ask()
    return () => { gone = true; clearTimeout(timer) }
  }, [id, live])
  if (!id) return null
  const reading = found?.name === server.name ? found.reading : { label: 'Monitoring', value: 'reading…', tone: 'quiet' as const }
  return (
    <figure aria-label={`${reading.label}: ${reading.value}`} className={cn('phone-dial', `phone-${reading.tone}`)}>
      <svg viewBox="0 0 120 120" aria-hidden>
        <circle cx="60" cy="60" r="50" pathLength={100} className="phone-track" />
        <circle cx="60" cy="60" r="50" pathLength={100} className="phone-fill" style={{ strokeDashoffset: 100 - (reading.percent ?? (reading.tone === 'quiet' ? 0 : 100)) }} />
        {live && <circle cx="60" cy="60" r="41" pathLength={100} className="phone-sweep" />}
      </svg>
      <figcaption>
        <span key={reading.value} className="phone-changed block text-xl font-semibold">{reading.value}</span>
        <span className="hud-small block text-muted">{reading.label}</span>
      </figcaption>
    </figure>
  )
}
