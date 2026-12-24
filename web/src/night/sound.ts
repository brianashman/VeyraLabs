/**
 * The office's sounds: most are made here with Web Audio; footsteps, switches and knocks are Kenney's CC0 recordings
 * (public/night/sfx), fetched once the first gesture opens the sound. Music is separate and off until switched on (Music: Stable Audio). Nothing starts until the person's first click or key press. A sound is heard from its place and fades with distance.
 *
 * To add one for something clickable: an entry in `clicks`, under the thing's id in things.ts.
 * An alert here only ever repeats what the rack's tag and the headline already show.
 */
import { rackX } from './rackList'
import { things } from './things'

type Point = readonly [number, number, number]
export type Floor = 'wood' | 'metal' | 'tile'

const KEY = 'veyralabs.night.sound'
export type SoundChoice = { volume: number; muted: boolean; music: boolean; musicVolume: number }

export function soundChoice(): SoundChoice {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<SoundChoice>
    const level = (n: number) => Math.min(1, Math.max(0, n))
    return { volume: level(saved.volume ?? 0.35), muted: saved.muted === true, music: saved.music !== false, musicVolume: level(saved.musicVolume ?? 0.3) }
  } catch {
    return { volume: 0.35, muted: false, music: true, musicVolume: 0.3 }
  }
}

/** A short burst: a recording (one of several), filtered noise, or a tone, that starts `after` seconds from now and dies away. */
type Burst = { after?: number; for: number; level: number; rise?: number } & (
  | { sample: string[] }
  | { noise: BiquadFilterType; at: number; q?: number; to?: number }
  | { tone: OscillatorType; at: number; to?: number }
)

const knock = (at: number, level = 0.3, after = 0): Burst => ({ noise: 'bandpass', at, q: 2, level, for: 0.07, after })
const beep = (at: number, level = 0.12, after = 0, length = 0.18): Burst => ({ tone: 'sine', at, level, for: length, after, rise: 0.012 })
const hiss = (at: number, level: number, length: number, after = 0): Burst => ({ noise: 'bandpass', at, q: 0.8, level, for: length, after, rise: length * 0.2 })

const five = (name: string) => [0, 1, 2, 3, 4].map((n) => `${name}-${n}`)
const keys = ['key-0', 'key-1']
const sample = (names: string | string[], level: number, after = 0): Burst => ({ sample: [names].flat(), level, after, for: 0.6 })
const recordings = [...five('wood'), ...five('tile'), ...five('metal'), ...keys, 'switch', 'breaker', 'tick', 'door', 'can']

/** What each thing sounds like when clicked. */
export const clicks: Record<string, Burst[]> = {
  'desk-lamp': [sample('switch', 0.5)],
  'floor-lamp': [sample('switch', 0.5)],
  breaker: [sample('breaker', 0.8)],
  coffee: [hiss(700, 0.18, 2.5), hiss(2600, 0.07, 3, 1.8), knock(300, 0.3, 0.02)],
  printer: [hiss(1800, 0.1, 0.6), hiss(1500, 0.1, 0.6, 0.8), hiss(1900, 0.1, 0.6, 1.6)],
  cooling: [{ noise: 'lowpass', at: 250, to: 1400, level: 0.3, for: 5, rise: 2 }],
  cat: [{ tone: 'triangle', at: 620, to: 430, level: 0.14, for: 0.5, rise: 0.08 }],
  lift: [beep(880, 0.12, 0, 0.6), hiss(260, 0.2, 1.4, 0.4)],
  vending: [knock(900), hiss(400, 0.1, 0.5, 0.1), sample('can', 0.7, 0.75)],
  aquarium: [{ tone: 'sine', at: 300, to: 700, level: 0.1, for: 0.09 }, { tone: 'sine', at: 350, to: 800, level: 0.08, for: 0.09, after: 0.22 }],
  whiteboard: [hiss(3200, 0.07, 0.18)],
  duck: [{ tone: 'triangle', at: 520, to: 880, level: 0.12, for: 0.11, rise: 0.02 }, { tone: 'triangle', at: 760, to: 480, level: 0.1, for: 0.14, after: 0.13 }],
  cooler: [0, 0.22, 0.5, 0.95].map((after): Burst => ({ tone: 'sine', at: 180, to: 420, level: 0.16, for: 0.12, after })),
  bookshelf: [hiss(900, 0.14, 0.35)],
  bell: [beep(2093, 0.14, 0, 1.4), beep(5274, 0.04, 0, 0.7)],
  clock: [sample('tick', 0.4), sample('tick', 0.35, 1)],
  phone: [knock(700), beep(425, 0.08, 0.25, 0.9)],
  bin: [hiss(2500, 0.08, 0.15), knock(350, 0.25, 1.05)],
  laptop: [sample(keys, 0.3), sample(keys, 0.2, 0.09)],
  console: [sample(keys, 0.3), sample(keys, 0.25, 0.11), sample(keys, 0.2, 0.2)],
}

const steps: Record<Floor, Burst[]> = {
  wood: [sample(five('wood'), 0.45)],
  metal: [sample(five('metal'), 0.25)],
  tile: [sample(five('tile'), 0.4)],
}

/** The floor under a point of the plan in floor.ts. */
export const floorAt = (x: number, z: number): Floor => (z > 5.5 ? 'tile' : x > 1.35 ? 'metal' : 'wood')

/** One is fetched only when it is its turn to play. */
const tracks = [3, 1, 2, 4].map((n) => `/night/music/track-${n}.ogg`)

/** The middle of each window, from room.ts. */
const windows: Point[] = [[-5.9, 1.8, -5.5], [-0.55, 1.8, -5.5], [-8, 1.8, -2.55], [-8, 1.8, 2], [-3.4, 1.6, 9.5]]

export type Sky = { rain: number; lightning: boolean }

export type OfficeSound = ReturnType<typeof createOfficeSound>

export function createOfficeSound(onTrack: (index: number) => void = () => {}) {
  let choice = soundChoice()
  let ctx: AudioContext | undefined, master: GainNode, noise: AudioBuffer
  let rainGain: GainNode | undefined, rainTone: BiquadFilterNode
  let sky: Sky = { rain: 0, lightning: false }
  let ear: Point = [0, 1.6, 0], walked: Point | undefined, stride = 0
  const born = performance.now()
  const decoded = new Map<string, AudioBuffer>()
  const well = new Map<string, boolean>()

  let player: HTMLAudioElement | undefined, track = 0, gestured = false
  const advance = () => {
    onTrack((track = (track + 1) % tracks.length))
    if (player) player.src = tracks[track]
  }
  const music = () => {
    if (!choice.music || !gestured || document.hidden) return player?.pause()
    if (!player) {
      player = new Audio(tracks[track])
      player.onended = () => {
        advance()
        void player!.play().catch(() => {})
      }
    }
    player.volume = choice.musicVolume
    // Refused without a gesture; the next one tries again.
    if (player.paused) void player.play().catch(() => {})
  }

  const loudness = () => (choice.muted ? 0 : choice.volume * choice.volume * 2)

  /** A place in the room that sounds come from. */
  const from = (at: Point) => {
    const panner = new PannerNode(ctx!, {
      panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 2.5, rolloffFactor: 1,
      positionX: at[0], positionY: at[1], positionZ: at[2],
    })
    panner.connect(master)
    return panner
  }

  const play = (bursts: Burst[], out: AudioNode) => {
    for (const b of bursts) {
      const start = ctx!.currentTime + (b.after ?? 0), end = start + b.for
      const gain = new GainNode(ctx!, { gain: 0 })
      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(b.level, start + (b.rise ?? 0.004))
      gain.gain.exponentialRampToValueAtTime(0.0001, end)
      let source: AudioScheduledSourceNode, last: AudioNode
      if ('sample' in b) {
        const buffer = decoded.get(b.sample[Math.floor(Math.random() * b.sample.length)])
        // Still on its way: better silent once than late.
        if (!buffer) continue
        const player = new AudioBufferSourceNode(ctx!, { buffer })
        player.connect(new GainNode(ctx!, { gain: b.level })).connect(out)
        player.start(start)
        continue
      }
      if ('noise' in b) {
        const player = new AudioBufferSourceNode(ctx!, { buffer: noise, loop: true })
        const filter = new BiquadFilterNode(ctx!, { type: b.noise, frequency: b.at, Q: b.q ?? 1 })
        if (b.to) filter.frequency.linearRampToValueAtTime(b.to, end)
        last = player.connect(filter)
        source = player
      } else {
        const tone = new OscillatorNode(ctx!, { type: b.tone, frequency: b.at })
        tone.frequency.setValueAtTime(b.at, start)
        if (b.to) tone.frequency.exponentialRampToValueAtTime(b.to, end)
        last = source = tone
      }
      last.connect(gain).connect(out)
      source.start(start)
      source.stop(end)
      // A place made for one sound is let go with it.
      source.onended = () => gain.disconnect()
    }
  }

  const once = (bursts: Burst[], at: Point) => {
    if (!ctx || ctx.state !== 'running' || choice.muted) return
    const place = from(at)
    play(bursts, place)
    const length = Math.max(...bursts.map((b) => (b.after ?? 0) + b.for))
    setTimeout(() => place.disconnect(), length * 1000 + 200)
  }

  /** Noise that goes on, through a filter, at a level. */
  const bed = (type: BiquadFilterType, frequency: number, level: number, out: AudioNode) => {
    const player = new AudioBufferSourceNode(ctx!, { buffer: noise, loop: true })
    const filter = new BiquadFilterNode(ctx!, { type, frequency })
    const gain = new GainNode(ctx!, { gain: level })
    player.connect(filter).connect(gain).connect(out)
    player.start(0, Math.random() * noise.duration)
    return { filter, gain }
  }

  /** Muffled in the middle of a room; clearer and louder beside a window. */
  const rainAt = () => {
    if (!ctx || !rainGain) return
    const near = Math.min(...windows.map((w) => Math.hypot(w[0] - ear[0], w[2] - ear[2])))
    const close = Math.max(0, 1 - near / 5)
    rainGain.gain.setTargetAtTime(sky.rain * (0.05 + close * 0.16), ctx.currentTime, 0.2)
    rainTone.frequency.setTargetAtTime(600 + close * 3000, ctx.currentTime, 0.2)
  }

  const start = () => {
    gestured = true
    music()
    if (ctx) return void (ctx.state === 'suspended' && !document.hidden && ctx.resume())
    ctx = new AudioContext()
    const context = ctx
    for (const name of recordings) {
      void fetch(`/night/sfx/${name}.ogg`).then((r) => r.arrayBuffer()).then((data) => context.decodeAudioData(data))
        .then((buffer) => decoded.set(name, buffer)).catch(() => {})
    }
    master = new GainNode(ctx, { gain: loudness() })
    // Holds the peaks down when several things sound at once.
    master.connect(new DynamicsCompressorNode(ctx, { threshold: -18, ratio: 6 })).connect(ctx.destination)
    noise = new AudioBuffer({ length: ctx.sampleRate * 3, sampleRate: ctx.sampleRate })
    const samples = noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    const rain = bed('lowpass', 800, 0, master)
    rainGain = rain.gain
    rainTone = rain.filter
    rainAt()
    // The server room: moving air and the note of the fans.
    const room = from([4.6, 1.2, -1.8])
    bed('lowpass', 340, 0.3, room)
    for (const [frequency, level] of [[100, 0.022], [151, 0.012]] as const) {
      const tone = new OscillatorNode(ctx, { frequency })
      tone.connect(new GainNode(ctx, { gain: level })).connect(room)
      tone.start()
    }
  }

  /** Typing in a terminal is heard from the desk, very quietly. */
  const typed = (e: KeyboardEvent) => {
    if (!e.repeat && e.target instanceof Element && e.target.closest('.xterm')) once([sample(keys, 0.12)], ear)
  }
  const hidden = () => {
    void (document.hidden ? ctx?.suspend() : ctx?.resume())
    music()
  }
  window.addEventListener('pointerdown', start)
  window.addEventListener('keydown', start)
  window.addEventListener('keydown', typed, true)
  document.addEventListener('visibilitychange', hidden)

  return {
    sky(next: Sky) {
      sky = next
      rainAt()
    },
    /**
     * Where the person listens from and which way they face, every frame. With `walking`, footsteps follow the
     * distance covered.
     */
    listen(at: Point, facing: Point, walking = false) {
      const moved = walked ? Math.hypot(at[0] - walked[0], at[2] - walked[2]) : 0
      walked = walking ? [...at] : undefined
      // A jump is a change of view, not a stride.
      if (walking && moved < 1 && (stride += moved) > 0.72) {
        stride = 0
        once(steps[floorAt(at[0], at[2])], [at[0], 0, at[2]])
      }
      if (Math.hypot(at[0] - ear[0], at[1] - ear[1], at[2] - ear[2]) > 0.02) {
        ear = [...at]
        rainAt()
      }
      if (!ctx) return
      const l = ctx.listener
      // Older engines only have the two setters.
      if (l.positionX) {
        l.positionX.value = at[0]; l.positionY.value = at[1]; l.positionZ.value = at[2]
        l.forwardX.value = facing[0]; l.forwardY.value = facing[1]; l.forwardZ.value = facing[2]
      } else {
        l.setPosition(...at)
        l.setOrientation(...facing, 0, 1, 0)
      }
    },
    /** A thing was clicked. */
    did(id: string, at?: Point) {
      // The click that does it may be the first one.
      start()
      const thing = things.find((t) => t.id === id)
      const from = at ?? thing?.at
      if (from && clicks[id]) once(clicks[id], from)
    },
    /** A door opened or closed there. */
    door(at: Point) {
      once([sample('door', 0.6), hiss(500, 0.08, 0.5, 0.05), sample('switch', 0.2, 0.55)], at)
    },
    thunder() {
      if (!sky.lightning) return
      const far = 1 + Math.random() * 2.5
      once([{ noise: 'lowpass', at: 180, to: 60, level: 0.9, for: 3.5, rise: 0.3, after: far }], ear)
    },
    /** Sounds once when a rack starts failing or is fixed. Not for what was already so when the office opened. */
    health(name: string, ok: boolean) {
      const before = well.get(name)
      well.set(name, ok)
      if (before === undefined || before === ok || performance.now() - born < 5000) return
      once(ok ? [beep(523, 0.12, 0, 0.5), beep(784, 0.12, 0.18, 0.8)] : [beep(587, 0.12, 0, 0.35), beep(440, 0.12, 0.4, 0.5)], [rackX(name), 1.8, -2])
    },
    /** How far through the track, from 0 to 1. */
    progress() {
      return player?.duration ? player.currentTime / player.duration : 0
    },
    /** The next music track, if music is on. */
    skip() {
      if (!choice.music) return
      gestured = true
      advance()
      music()
    },
    choose(next: SoundChoice) {
      choice = next
      localStorage.setItem(KEY, JSON.stringify(next))
      music()
      if (ctx) master.gain.setTargetAtTime(loudness(), ctx.currentTime, 0.05)
    },
    dispose() {
      window.removeEventListener('pointerdown', start)
      window.removeEventListener('keydown', start)
      window.removeEventListener('keydown', typed, true)
      document.removeEventListener('visibilitychange', hidden)
      void ctx?.close()
      player?.pause()
      player = undefined
      ctx = undefined
    },
  }
}
