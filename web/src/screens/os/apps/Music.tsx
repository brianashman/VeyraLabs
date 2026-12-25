/** A player for the app's own tracks. It plays on while its window is minimised and stops when it is closed. */
import { useEffect, useRef, useState } from 'react'
import { tracks } from '../../../night/playlist'
import './apps.css'

const time = (seconds: number) => Number.isFinite(seconds) ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}` : '0:00'

export function Music() {
  const audio = useRef<HTMLAudioElement>(null)
  const [track, setTrack] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [at, setAt] = useState(0)
  const [length, setLength] = useState(0)
  const [volume, setVolume] = useState(0.4)
  // Whether the next track should start by itself.
  const wanted = useRef(false)
  useEffect(() => { if (audio.current) audio.current.volume = volume }, [volume])
  useEffect(() => { if (wanted.current) void audio.current?.play().catch(() => {}) }, [track])
  const go = (to: number) => { wanted.current = true; setAt(0); setTrack((to + tracks.length) % tracks.length) }
  const toggle = () => {
    const player = audio.current!
    wanted.current = player.paused
    if (player.paused) void player.play().catch(() => {})
    else player.pause()
  }
  return (
    <div className="ax-app ax-music">
      {/* Nothing is fetched until a track is asked for. */}
      <audio ref={audio} src={tracks[track]} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)} onLoadedMetadata={(e) => setLength(e.currentTarget.duration)} onEnded={() => go(track + 1)} />
      <p className="ax-now">Track {track + 1}</p>
      <div className="ax-seek">
        <span>{time(at)}</span>
        <input type="range" aria-label="Position" min={0} max={length || 1} step={1} value={at} disabled={!length}
          onChange={(e) => { audio.current!.currentTime = Number(e.target.value); setAt(Number(e.target.value)) }} />
        <span>{time(length)}</span>
      </div>
      <div className="ax-buttons">
        <button type="button" className="os-btn" onClick={() => go(track - 1)}>Previous</button>
        <button type="button" className="os-btn os-primary" onClick={toggle}>{playing ? 'Pause' : 'Play'}</button>
        <button type="button" className="os-btn" onClick={() => go(track + 1)}>Next</button>
      </div>
      <label className="ax-volume">Volume <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} /></label>
      <ul className="ax-tracks">
        {tracks.map((src, i) => <li key={src}><button type="button" aria-current={i === track} onClick={() => go(i)}>Track {i + 1}</button></li>)}
      </ul>
    </div>
  )
}
