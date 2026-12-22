/** Work in progress: a star that turns and breathes, with a smaller one twinkling beside it. Still when motion is reduced. */
export default function Working({ size = 16, label }: { size?: number; label?: string }) {
  const star = 'M0-10C1-3.2 3.2-1 10 0C3.2 1 1 3.2 0 10C-1 3.2-3.2 1-10 0C-3.2-1-1-3.2 0-10Z'
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className="shrink-0"
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <g transform="translate(10 13)"><path className="working-star" d={star} /></g>
      <g transform="translate(19 5) scale(.45)"><path className="working-spark" d={star} /></g>
    </svg>
  )
}
