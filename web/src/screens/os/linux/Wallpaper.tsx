/** The chosen wallpaper, painted once at the size of the screen, and again only if the screen changes size. */
import { useEffect, useRef } from 'react'
import { useChoice } from './choice'
import { paintWall, wallOf } from './paint'

export function LinuxWallpaper({ darkFirst }: { darkFirst?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { wall, dark } = useChoice(darkFirst)
  useEffect(() => {
    const el = canvas.current!
    const draw = () => {
      const sharp = Math.min(devicePixelRatio, 2), w = Math.round(el.clientWidth * sharp), h = Math.round(el.clientHeight * sharp)
      if (!w || !h) return
      el.width = w
      el.height = h
      paintWall(el, wallOf(wall), dark)
    }
    // Watching the size also draws it the first time.
    const watch = new ResizeObserver(draw)
    watch.observe(el)
    return () => watch.disconnect()
  }, [wall, dark])
  return <canvas ref={canvas} className="os-wall" aria-hidden />
}

/** A small picture of a wallpaper, to choose by. */
export function Preview({ id, dark }: { id: string; dark: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => { paintWall(canvas.current!, wallOf(id), dark) }, [id, dark])
  return <canvas ref={canvas} width={192} height={108} aria-hidden />
}
