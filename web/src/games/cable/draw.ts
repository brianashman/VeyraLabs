/** Cable Run's drawings: a floor of tiles, a wall socket for the port, and a cable with its plug. */
import { HEIGHT, WIDTH, type Run, type Spot } from './rules'

export type Colors = { floor: string; line: string; cable: string; ink: string; danger: string }

const between = (a: Spot, b: Spot, by: number) => ({ x: a.x + (b.x - a.x) * by, y: a.y + (b.y - a.y) * by })

/** `moved` is how far the cable is from the last spot to the next, and `since` how long ago a port was filled. */
export function draw(canvas: HTMLCanvasElement, run: Run, colors: Colors, moved: number, since: number) {
  const pen = canvas.getContext('2d')!, cell = canvas.width / WIDTH
  const mid = (s: Spot) => [(s.x + 0.5) * cell, (s.y + 0.5) * cell] as const
  pen.fillStyle = colors.floor
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.fillStyle = colors.line
  for (let y = 0; y < HEIGHT; y++) for (let x = (y % 2); x < WIDTH; x += 2) pen.fillRect(x * cell, y * cell, cell, cell)

  // The port: a socket with its two contacts.
  const [px, py] = mid(run.port), side = cell * 0.76
  pen.fillStyle = colors.ink
  pen.beginPath()
  pen.roundRect(px - side / 2, py - side / 2, side, side, cell * 0.18)
  pen.fill()
  pen.fillStyle = colors.floor
  for (const off of [-0.16, 0.16]) pen.fillRect(px + cell * off - cell * 0.06, py - cell * 0.16, cell * 0.12, cell * 0.32)

  // A ring spreads from the port just filled, which is where the plug is.
  if (since < 350 && !run.over) {
    const [hx, hy] = mid(run.cable[0])
    pen.strokeStyle = colors.cable
    pen.globalAlpha = 1 - since / 350
    pen.lineWidth = cell * 0.12
    pen.beginPath()
    pen.arc(hx, hy, cell * (0.4 + since / 250), 0, Math.PI * 2)
    pen.stroke()
    pen.globalAlpha = 1
  }

  // The cable slides: its plug is on the way to the next spot and its far end is leaving the last one.
  const cable = run.cable, last = cable.length - 1
  const head = run.over ? cable[0] : between(cable[1], cable[0], moved)
  const end = run.over ? cable[last] : between(run.tail, cable[last], moved)
  pen.lineCap = 'round'
  pen.lineJoin = 'round'
  const line = () => {
    pen.beginPath()
    pen.moveTo(...mid(head))
    for (const spot of cable.slice(1)) pen.lineTo(...mid(spot))
    pen.lineTo(...mid(end))
    pen.stroke()
  }
  pen.strokeStyle = run.over ? colors.danger : colors.cable
  pen.lineWidth = cell * 0.56
  line()
  pen.strokeStyle = '#ffffff55'
  pen.lineWidth = cell * 0.14
  line()

  // The plug, pointing the way it goes.
  const [hx, hy] = mid(head)
  pen.save()
  pen.translate(hx, hy)
  pen.rotate({ right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[run.way])
  pen.fillStyle = colors.ink
  pen.beginPath()
  pen.roundRect(-cell * 0.34, -cell * 0.34, cell * 0.62, cell * 0.68, cell * 0.14)
  pen.fill()
  pen.fillStyle = '#d9a94a'
  for (const off of [-0.16, 0.08]) pen.fillRect(cell * 0.28, cell * off, cell * 0.16, cell * 0.08)
  pen.restore()
}
