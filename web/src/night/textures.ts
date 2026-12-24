import * as THREE from 'three'
import { random } from './kit'
import { machines, realMachines } from './rackList'

/** Everything written or drawn in the office is painted on a canvas here, so nothing is downloaded. */
const MONO = "'JetBrains Mono Variable', ui-monospace, monospace"
const SANS = "'Source Sans 3 Variable', system-ui, sans-serif"

export function painted(width: number, height: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const g = canvas.getContext('2d')!
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  const paint = () => {
    g.clearRect(0, 0, width, height)
    draw(g, width, height)
    texture.needsUpdate = true
  }
  paint()
  return { texture, paint }
}

/** A lit screen. Its brightness is set above 1 so the text blooms a little. */
export function screenMaterial(texture: THREE.Texture, power = 1.25) {
  const material = new THREE.MeshBasicMaterial({ map: texture, fog: false })
  material.color.setScalar(power)
  return material
}

function screenBase(g: CanvasRenderingContext2D, w: number, h: number, title: string) {
  g.fillStyle = '#0c1210'
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#18211e'
  g.fillRect(0, 0, w, 30)
  g.fillStyle = '#8fa398'
  g.font = `600 17px ${SANS}`
  g.fillText(title, 14, 21)
}

/** The monitoring screen, which follows the real servers. */
export function monitorScreen(healthy: (name: string) => boolean) {
  return painted(512, 300, (g, w, h) => {
    screenBase(g, w, h, 'Monitoring · this office')
    const down = realMachines.filter((m) => !healthy(m.name))
    machines.forEach((machine, i) => {
      const ok = !machine.real || healthy(machine.name)
      const y = 66 + i * 38
      if (!ok) {
        g.fillStyle = '#3a2a10'
        g.fillRect(8, y - 24, w - 16, 34)
      }
      g.fillStyle = ok ? '#6fbf8a' : '#f0a63a'
      g.fillRect(20, y - 14, 12, 12)
      g.font = `600 18px ${MONO}`
      g.fillStyle = '#d5ded6'
      g.fillText(machine.name, 46, y - 2)
      g.font = `15px ${MONO}`
      g.fillStyle = '#7f9187'
      g.fillText(machine.check, 176, y - 2)
      g.fillStyle = ok ? '#6fbf8a' : '#f0a63a'
      g.fillText(ok ? 'UP' : 'DOWN', 440, y - 2)
    })
    g.fillStyle = down.length ? '#f0a63a' : '#5f7569'
    g.font = `15px ${MONO}`
    const summary = down.length === 0 ? 'all checks passing'
      : down.length === 1 ? `1 alert open · ${down[0].name} ${down[0].real.trouble}` : `${down.length} alerts open · ${down.map((m) => m.name).join(', ')}`
    g.fillText(summary, 20, h - 18)
  })
}

/** A terminal that keeps a log scrolling. */
export function logScreen(title: string, seed: number) {
  const rng = random(seed)
  const hosts = machines.map((m) => m.name)
  const things = ['sshd: session opened for deploy', 'systemd: Started Daily apt activities', 'cron: (root) CMD run-parts', 'kernel: eth0 link up 1000Mbps',
    'sudo: ops : COMMAND=/usr/bin/journalctl', 'chronyd: Selected source 10.0.0.1', 'nginx: GET /health 200', 'rsync: sent 48.2M bytes', 'postgres: checkpoint complete']
  const clock = new Date()
  let seconds = clock.getHours() * 3600 + clock.getMinutes() * 60
  const line = () => {
    seconds += 1 + Math.floor(rng() * 40)
    const at = [seconds / 3600 % 24, seconds / 60 % 60, seconds % 60].map((v) => String(Math.floor(v)).padStart(2, '0')).join(':')
    return `${at} ${hosts[Math.floor(rng() * hosts.length)]} ${things[Math.floor(rng() * things.length)]}`
  }
  const lines = Array.from({ length: 15 }, line)
  const screen = painted(512, 300, (g, w, h) => {
    screenBase(g, w, h, title)
    g.font = `14px ${MONO}`
    lines.forEach((text, i) => {
      g.fillStyle = i === lines.length - 1 ? '#cfe0d3' : '#6f8f7d'
      g.fillText(text, 12, 50 + i * 16.4)
    })
    g.fillStyle = '#cfe0d3'
    g.fillRect(12, h - 14, 9, 3)
  })
  return { ...screen, advance: () => { lines.shift(); lines.push(line()); screen.paint() } }
}

export function codeScreen(seed: number) {
  const rng = random(seed)
  return painted(512, 300, (g, w, h) => {
    screenBase(g, w, h, 'inventory.service')
    const colors = ['#8fb6a0', '#c9b98a', '#7f9ab5', '#a9b2ac']
    for (let i = 0; i < 14; i++) {
      let x = 40 + (rng() < 0.4 ? 24 : 0)
      g.fillStyle = '#46544d'
      g.font = `13px ${MONO}`
      g.fillText(String(i + 1).padStart(2), 10, 56 + i * 17)
      for (let part = 0; part < 1 + rng() * 3; part++) {
        const length = 30 + rng() * 90
        g.fillStyle = colors[Math.floor(rng() * colors.length)]
        g.fillRect(x, 48 + i * 17, length, 7)
        x += length + 12
      }
    }
  })
}

/** Short, checked facts that the whiteboard steps through when clicked. Page 0 is the office network. */
const boardTips = [
  ['ss -tlnp', 'lists listening TCP sockets', 'and, with sudo, the process', 'that owns each one'],
  ['chmod 640 file', 'owner: read and write', 'group: read', 'others: nothing'],
  ['192.168.1.0/24', '256 addresses', '254 usable hosts', '.255 is the broadcast'],
  ['journalctl -u nginx -b', 'the log of one unit', 'since the last boot'],
  ['well-known ports', '22 SSH    53 DNS', '80 HTTP   443 HTTPS'],
  ['full disk?', 'df -h shows disk space', 'df -i shows inodes', 'either can run out'],
  ['tail -f /var/log/syslog', 'follows new log lines', 'Ctrl+C stops'],
  ['kill', 'asks a process to stop', 'kill -9 forces it'],
  ['systemctl enable', 'starts a service at boot,', 'but not now'],
  ['DNS', 'turns names into addresses', 'test it: dig example.com'],
  ['default gateway', 'takes traffic bound for', 'other networks', 'see: ip route'],
  ['SSH keys', 'share the .pub file', 'never share the private key'],
  ['sudo -l', 'lists what you may run', 'with sudo'],
  ['cannot connect?', '"Connection refused": often', 'nothing is listening', 'timeout: suggests filtering'],
  ['HTTPS', 'encrypts traffic, but does', 'not prove a site is', 'trustworthy'],
]

export function whiteboard(page: () => number = () => 0) {
  return painted(1024, 560, (g, w, h) => {
    g.fillStyle = '#c9ccc4'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = '#2f4a5c'
    g.fillStyle = '#2f4a5c'
    g.lineWidth = 4
    const tip = boardTips[(page() % (boardTips.length + 1)) - 1]
    if (tip) {
      g.font = `600 58px ${SANS}`
      g.fillText(tip[0], 60, 120)
      g.font = `600 42px ${SANS}`
      tip.slice(1).forEach((line, i) => g.fillText(line, 60, 220 + i * 76))
      return
    }
    g.font = `600 34px ${SANS}`
    g.fillText('office network', 40, 56)
    const node = (x: number, y: number, name: string) => {
      g.strokeRect(x, y, 170, 70)
      g.fillText(name, x + 24, y + 45)
    }
    const link = (...points: number[]) => {
      g.beginPath()
      g.moveTo(points[0], points[1])
      for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1])
      g.stroke()
    }
    node(60, 110, 'router')
    node(330, 110, 'firewall')
    node(600, 110, 'switch')
    node(330, 300, 'web-01')
    node(560, 300, 'db-01')
    node(790, 300, 'files-01')
    link(230, 145, 330, 145)
    link(500, 145, 600, 145)
    link(685, 180, 685, 240, 415, 240, 415, 300)
    link(645, 240, 645, 300)
    link(685, 240, 875, 240, 875, 300)
    g.strokeStyle = g.fillStyle = '#9c3f2c'
    g.lineWidth = 3
    g.strokeRect(318, 288, 194, 94)
    g.font = `26px ${SANS}`
    g.fillText('port? check after reboot', 300, 420)
    g.fillStyle = '#31513a'
    g.fillText('on call this week: you', 40, 500)
    g.fillText('backups  ✓ mon  ✓ tue  ✓ wed', 560, 500)
  })
}

export function sign(text: string, fill: string, ink: string, width = 512, height = 128, size = 58) {
  return painted(width, height, (g, w, h) => {
    g.fillStyle = fill
    g.fillRect(0, 0, w, h)
    g.fillStyle = ink
    g.font = `700 ${size}px ${SANS}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    // A long name is set smaller rather than cut off at both ends.
    const wide = g.measureText(text).width
    if (wide > w * 0.92) g.font = `700 ${(size * w * 0.92) / wide}px ${SANS}`
    g.fillText(text, w / 2, h / 2 + 3)
  }).texture
}

/** A wall clock that shows the real time. */
export function clockFace(seconds: () => boolean = () => false) {
  return painted(256, 256, (g) => {
    const now = new Date()
    g.fillStyle = '#d8d6c8'
    g.beginPath()
    g.arc(128, 128, 122, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = '#23261f'
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      g.lineWidth = i % 3 === 0 ? 9 : 4
      g.beginPath()
      g.moveTo(128 + Math.sin(a) * 96, 128 - Math.cos(a) * 96)
      g.lineTo(128 + Math.sin(a) * 112, 128 - Math.cos(a) * 112)
      g.stroke()
    }
    const hand = (turn: number, length: number, width: number) => {
      g.lineWidth = width
      g.lineCap = 'round'
      g.beginPath()
      g.moveTo(128, 128)
      g.lineTo(128 + Math.sin(turn * Math.PI * 2) * length, 128 - Math.cos(turn * Math.PI * 2) * length)
      g.stroke()
    }
    hand((now.getHours() % 12 + now.getMinutes() / 60) / 12, 60, 11)
    hand(now.getMinutes() / 60, 90, 7)
    if (seconds()) {
      g.strokeStyle = '#9c3f2c'
      hand(now.getSeconds() / 60, 100, 3)
    }
  })
}

/** A soft round spot, for steam and halos. */
export function softDot() {
  return painted(64, 64, (g) => {
    const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    fade.addColorStop(0, 'rgba(255,255,255,0.9)')
    fade.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = fade
    g.fillRect(0, 0, 64, 64)
  }).texture
}
