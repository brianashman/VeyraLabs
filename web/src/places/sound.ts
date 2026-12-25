/**
 * The sounds of a 3D place, each heard from where it comes from and fading with distance. Two levels: what happens
 * when the visitor does something and the room's own noise, and the night office's optional music (M). Most are made here with Web Audio, the way the night
 * office makes its own; footsteps and keys are the Kenney CC0 recordings it already carries (public/night/sfx).
 * Nothing starts until the first click or key press.
 */
import { keyOf, choose as remember, feel, onFeel, elsewhere } from './feel'
import MadeSounds, { type MadeSound } from './madeSounds'
import { createMusic } from '../night/playlist'
import { rainBed, strike, thunder, untilStrike } from './rain'

type Point = readonly [number, number, number]
export type Floor = 'wood' | 'tile' | 'metal'
/** What can be done that is heard. */
export type Deed = 'paper' | 'computer' | 'door' | 'switch' | 'card' | 'refused' | 'plug' | 'unplug' | 'ring' | 'thud' | 'phone' | 'buzz' | 'trip' | 'dark' | 'relay' | 'click' | 'alarm' | 'coffee' | 'pour' | 'bell' | 'splash' | 'squeak' | 'step'

// The hall's own sounds, and how much each is raised to sit with the rest (some were written very quiet).
const HALL: Partial<Record<Deed, [string, number]>> = {
  phone: ['createDeskPhoneRing', 1], buzz: ['createWorkPhoneMessage', 2.5], trip: ['createBreakerTrip', 1.2], dark: ['createCagePowerLoss', 1.4],
  relay: ['createEmergencyLightRelay', 2], click: ['createFailingDriveClick', 8], alarm: ['createQuietAlarm', 3.5],
}

/** What a place sounds like. */
export type Scape = {
  floor: (x: number, z: number) => Floor
  /** Noise that goes on, from a place: a machine humming, the street behind a window. */
  beds: { at: Point; kind: 'fan' | 'street'; level: number }[]
  /** Something heard now and then, every so many seconds. */
  /** Made sounds that go on from a place: a building, a conveyor. */
  loops?: { at: Point | null; sound: string; level?: number }[]
  events: { at: Point; sound: 'typing' | 'phone' | 'birds' | 'cooler' | 'tick' | 'voices'; every: [number, number] }[]
  /** Rain on the windows of the place, and the lightning that comes with it. */
  rain?: { amount: number; windows: Point[] }
}

export type Levels = { effects: number; ambience: number; calls: number; muted: boolean; music: boolean; musicVolume: number }

/** As set for every place and the night office. */
export const levels = (): Levels => ({
  effects: feel.nightVolume / 100, ambience: feel.roomVolume / 100, calls: feel.callVolume / 100,
  muted: !feel.nightSound, music: feel.nightMusic, musicVolume: feel.nightMusicVolume / 100,
})

const keep = (next: Levels) => remember({
  nightVolume: Math.round(next.effects * 100), roomVolume: Math.round(next.ambience * 100), callVolume: Math.round(next.calls * 100),
  nightSound: !next.muted, nightMusic: next.music, nightMusicVolume: Math.round(next.musicVolume * 100),
})

const five = (name: string) => [0, 1, 2, 3, 4].map((n) => `${name}-${n}`)
const recordings = [...five('wood'), ...five('tile'), ...five('metal'), 'key-0', 'key-1', 'switch', 'door', 'tick']
const any = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]

export type PlaceSound = ReturnType<typeof createPlaceSound>

export function createPlaceSound(scape: Scape) {
  let choice = levels()
  let ctx: AudioContext | undefined, actions: GainNode, ambience: GainNode, phones: GainNode, noise: AudioBuffer
  let walked: Point | undefined, stride = 0, ear: Point = [0, 1.6, 0]
  const decoded = new Map<string, AudioBuffer>()
  const timers = new Set<number>()
  let room: ConvolverNode
  // Made sounds that are on now, by a name the place gives them; kept so one asked for early starts with the rest.
  const on = new Map<string, { sound: string; at: Point | null; level: number; made?: MadeSound; gain?: GainNode }>()
  // Each running noise, so that a part of a place can fall silent when its power goes.
  const running: { at: Point; gain: GainNode }[] = []
  let stopped: (at: Point) => boolean = () => false
  const loud = (n: number) => (choice.muted ? 0 : n * n * 2)

  const player = createMusic()
  let gestured = false
  const music = () => player.set(choice.music && gestured && !document.hidden, choice.musicVolume)
  const apply = (next: Levels) => {
    choice = next
    music()
    if (!ctx) return
    actions.gain.setTargetAtTime(loud(next.effects), ctx.currentTime, 0.05)
    ambience.gain.setTargetAtTime(loud(next.ambience), ctx.currentTime, 0.05)
    phones.gain.setTargetAtTime(loud(next.calls), ctx.currentTime, 0.05)
  }
  const choose = (next: Levels) => {
    apply(next)
    keep(next)
  }
  const unhear = onFeel(() => apply(levels()))

  const from = (at: Point, out: AudioNode) => {
    const panner = new PannerNode(ctx!, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 1.4, rolloffFactor: 1.2, positionX: at[0], positionY: at[1], positionZ: at[2] })
    panner.connect(out)
    return panner
  }
  const play = (name: string, level: number, out: AudioNode, after = 0) => {
    const buffer = decoded.get(name)
    if (!buffer) return
    const source = new AudioBufferSourceNode(ctx!, { buffer })
    source.connect(new GainNode(ctx!, { gain: level })).connect(out)
    source.start(ctx!.currentTime + after)
  }
  /** A short noise or tone that dies away. */
  const burst = (out: AudioNode, level: number, length: number, after: number, from: { noise: number; q?: number } | { tone: number; to?: number }) => {
    const start = ctx!.currentTime + after
    const gain = new GainNode(ctx!, { gain: 0 })
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(level, start + Math.min(0.02, length / 4))
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
    let source: AudioScheduledSourceNode, last: AudioNode
    if ('noise' in from) {
      source = new AudioBufferSourceNode(ctx!, { buffer: noise, loop: true })
      last = source.connect(new BiquadFilterNode(ctx!, { type: 'bandpass', frequency: from.noise, Q: from.q ?? 1 }))
    } else {
      const tone = new OscillatorNode(ctx!, { frequency: from.tone })
      if (from.to) tone.frequency.exponentialRampToValueAtTime(from.to, start + length)
      last = source = tone
    }
    last.connect(gain).connect(out)
    source.start(start)
    source.stop(start + length)
    source.onended = () => gain.disconnect()
  }

  const happenings: Record<Scape['events'][number]['sound'], (out: AudioNode) => number> = {
    typing: (out) => {
      let t = 0
      for (let i = 0, n = 4 + Math.floor(Math.random() * 12); i < n; i++) play(any(['key-0', 'key-1']), 0.25, out, (t += 0.08 + Math.random() * 0.14))
      return t + 0.3
    },
    phone: (out) => {
      for (const ring of [0, 1.6]) for (let i = 0; i < 10; i++) burst(out, 0.09, 0.05, ring + i * 0.06, { tone: i % 2 ? 1150 : 950 })
      return 2.5
    },
    birds: (out) => {
      for (let i = 0, n = 2 + Math.floor(Math.random() * 4); i < n; i++) burst(out, 0.03, 0.09, i * 0.17, { tone: 3200 + Math.random() * 900, to: 2600 + Math.random() * 900 })
      return 1
    },
    cooler: (out) => {
      for (const t of [0, 0.22, 0.5, 0.95]) burst(out, 0.12, 0.12, t, { tone: 180, to: 420 })
      return 1.2
    },
    // Somebody talking across the floor: a few syllables with no words in them.
    voices: (out) => {
      let t = 0
      const pitch = 320 + Math.random() * 260
      for (let i = 0, n = 5 + Math.floor(Math.random() * 9); i < n; i++) {
        burst(out, 0.16, 0.14, t, { noise: pitch * (1 + Math.random() * 0.9), q: 7 })
        t += 0.12 + Math.random() * 0.14
      }
      return t + 0.3
    },
    tick: (out) => {
      burst(out, 0.08, 0.03, 0, { noise: 2600, q: 6 })
      return 0.1
    },
  }

  const happen = (event: Scape['events'][number]) => {
    const [low, high] = event.every
    const timer = window.setTimeout(() => {
      timers.delete(timer)
      if (ctx && ctx.state === 'running' && choice.ambience) {
        const place = from(event.at, ambience)
        window.setTimeout(() => place.disconnect(), happenings[event.sound](place) * 1000 + 200)
      }
      happen(event)
    }, (low + Math.random() * (high - low)) * 1000)
    timers.add(timer)
  }

  const run = (id: string) => {
    const l = on.get(id)
    if (!l || !ctx) return
    l.made = MadeSounds[l.sound](ctx)
    l.gain = new GainNode(ctx, { gain: l.level })
    l.made.output.connect(l.gain).connect(l.at ? from(l.at, ambience) : ambience)
    l.made.start()
  }
  /** Starts or stops a made sound that goes on. Without a place it is all around. */
  function loop(id: string, sound: string, at: Point | null, wanted: boolean, level = 1) {
    const l = on.get(id)
    if (wanted === !!l) return
    if (l) {
      l.made?.stop(1.2)
      on.delete(id)
      return
    }
    on.set(id, { sound, at, level })
    run(id)
  }

  let rain: ReturnType<typeof rainBed> | undefined
  const rainAt = () => scape.rain && rain?.(scape.rain.amount, Math.min(...scape.rain.windows.map((w) => Math.hypot(w[0] - ear[0], w[2] - ear[2]))))
  const lightning = (after: number) => {
    const timer = window.setTimeout(() => {
      timers.delete(timer)
      if (ctx && ctx.state === 'running') {
        strike()
        if (!choice.muted) thunder(ctx, noise, ambience)
      }
      lightning(untilStrike(false, Math.random()))
    }, after * 1000)
    timers.add(timer)
  }

  const start = () => {
    gestured = true
    music()
    if (ctx) return void (ctx.state === 'suspended' && !document.hidden && ctx.resume())
    const context = (ctx = new AudioContext())
    for (const name of recordings) {
      void fetch(`/night/sfx/${name}.ogg`).then((r) => r.arrayBuffer()).then((data) => context.decodeAudioData(data))
        .then((buffer) => decoded.set(name, buffer)).catch(() => {})
    }
    const limit = new DynamicsCompressorNode(context, { threshold: -18, ratio: 6 })
    limit.connect(context.destination)
    actions = new GainNode(context, { gain: loud(choice.effects) })
    ambience = new GainNode(context, { gain: loud(choice.ambience) })
    actions.connect(limit)
    phones = new GainNode(context, { gain: loud(choice.calls) })
    phones.connect(limit)
    // A large hard hall: a short tail of dying noise.
    const tail = new AudioBuffer({ length: context.sampleRate * 1.4, numberOfChannels: 2, sampleRate: context.sampleRate })
    for (let c = 0; c < 2; c++) tail.getChannelData(c).forEach((_, i, all) => { all[i] = (Math.random() * 2 - 1) * (1 - i / all.length) ** 3 })
    room = new ConvolverNode(context, { buffer: tail })
    room.connect(new GainNode(context, { gain: 0.25 })).connect(actions)
    ambience.connect(limit)
    noise = new AudioBuffer({ length: context.sampleRate * 3, sampleRate: context.sampleRate })
    const samples = noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    for (const bed of scape.beds) {
      const out = new GainNode(context, { gain: stopped(bed.at) ? 0 : 1 })
      out.connect(from(bed.at, ambience))
      running.push({ at: bed.at, gain: out })
      const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true })
      const gain = new GainNode(context, { gain: bed.level })
      source.connect(new BiquadFilterNode(context, { type: 'lowpass', frequency: bed.kind === 'fan' ? 420 : 520 })).connect(gain).connect(out)
      source.start(0, Math.random() * noise.duration)
      // A fan has a note to it; traffic swells and falls away.
      const tone = new OscillatorNode(context, { frequency: bed.kind === 'fan' ? 118 : 0.07 + Math.random() * 0.06 })
      const swell = tone.connect(new GainNode(context, { gain: bed.level * (bed.kind === 'fan' ? 0.07 : 0.6) }))
      if (bed.kind === 'fan') swell.connect(out)
      else swell.connect(gain.gain)
      tone.start()
    }
    for (const event of scape.events) happen(event)
    if (scape.rain) {
      rain = rainBed(context, noise, ambience)
      rainAt()
      lightning(30)
    }
    scape.loops?.forEach((l, i) => loop(`scape${i}`, l.sound, l.at, true, l.level))
    for (const [id, l] of on) if (!l.made) run(id)
  }
  const key = (e: KeyboardEvent) => {
    const writing = e.target instanceof Element && (!!e.target.closest('input, textarea, select') || elsewhere(e.target))
    if (keyOf(e) === 'm' && !writing && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) choose({ ...choice, music: !choice.music })
  }

  const typed = (e: KeyboardEvent) => {
    if (!e.repeat && ctx && e.target instanceof Element && e.target.closest('input, textarea')) play(any(['key-0', 'key-1']), 0.2, actions)
  }
  const hidden = () => {
    void (document.hidden ? ctx?.suspend() : ctx?.resume())
    music()
  }
  window.addEventListener('pointerdown', start)
  window.addEventListener('keydown', start)
  window.addEventListener('keydown', key)
  window.addEventListener('keydown', typed, true)
  document.addEventListener('visibilitychange', hidden)

  return {
    /** Where the visitor listens from and which way they face, every frame. Footsteps follow the distance walked. */
    listen(at: Point, facing: Point) {
      const moved = walked ? Math.hypot(at[0] - walked[0], at[2] - walked[2]) : 0
      walked = [at[0], at[1], at[2]]
      ear = walked
      if (moved > 0.02) rainAt()
      // A jump is a change of view, not a stride.
      if (moved < 1 && (stride += moved) > 0.72) {
        stride = 0
        if (ctx) play(any(five(scape.floor(ear[0], ear[2]))), 0.4, from([ear[0], 0, ear[2]], actions))
      }
      if (!ctx) return
      const l = ctx.listener
      // Older engines only have the two setters.
      if (l.positionX) {
        l.positionX.value = at[0]; l.positionY.value = at[1]; l.positionZ.value = at[2]
        l.forwardX.value = facing[0]; l.forwardY.value = facing[1]; l.forwardZ.value = facing[2]
      } else {
        l.setPosition(at[0], at[1], at[2])
        l.setOrientation(facing[0], facing[1], facing[2], 0, 1, 0)
      }
    },
    /** Something was done at a place in the room. */
    did(what: Deed, at: Point) {
      start()
      const place = from(at, what === 'ring' || what === 'phone' || what === 'buzz' ? phones : actions)
      const hall = HALL[what]
      if (hall) {
        const made = MadeSounds[hall[0]](ctx!), gain = new GainNode(ctx!, { gain: hall[1] })
        made.output.connect(gain).connect(place)
        gain.connect(room)
        made.start()
        window.setTimeout(() => { gain.disconnect(); place.disconnect() }, 4500)
        return
      }
      if (what === 'paper') {
        burst(place, 0.16, 0.22, 0, { noise: 3400, q: 0.7 })
        burst(place, 0.1, 0.18, 0.12, { noise: 2200, q: 0.9 })
      } else if (what === 'computer') {
        play('key-0', 0.5, place)
        burst(place, 0.09, 0.25, 0.08, { tone: 660 })
        burst(place, 0.09, 0.35, 0.18, { tone: 990 })
      } else if (what === 'door') {
        play('door', 0.7, place)
        burst(place, 0.08, 0.5, 0.05, { noise: 500 })
        play('switch', 0.2, place, 0.55)
      } else if (what === 'switch') play('switch', 0.6, place)
      else if (what === 'thud') {
        // Something heavy set down.
        burst(place, 0.16, 0.5, 0, { noise: 260 })
        burst(place, 0.12, 0.3, 0, { tone: 85 })
      }
      else if (what === 'card') {
        burst(place, 0.12, 0.1, 0, { tone: 1320 })
        burst(place, 0.12, 0.16, 0.12, { tone: 1760 })
        play('switch', 0.4, place, 0.3)
      } else if (what === 'ring') {
        for (const ring of [0, 0.5]) for (let i = 0; i < 8; i++) burst(place, 0.09, 0.09, ring + i * 0.045, { tone: i % 2 ? 1150 : 950 })
      } else if (what === 'refused') {
        for (const t of [0, 0.18]) burst(place, 0.14, 0.14, t, { tone: 240 })
      } else if (what === 'step') play(any(five(scape.floor(at[0], at[2]))), 0.3, place)
      else if (what === 'coffee') {
        play('switch', 0.4, place)
        burst(place, 0.14, 1.2, 0.1, { noise: 500, q: 2 })
        burst(place, 0.09, 1.6, 1.2, { noise: 2600, q: 0.8 })
      } else if (what === 'pour') for (const t of [0, 0.22, 0.5, 0.95]) burst(place, 0.16, 0.12, t, { tone: 180, to: 420 })
      else if (what === 'bell') { burst(place, 0.2, 1.4, 0, { tone: 2093 }); burst(place, 0.06, 0.7, 0, { tone: 5274 }) }
      else if (what === 'splash') { burst(place, 0.1, 0.09, 0, { tone: 300, to: 700 }); burst(place, 0.08, 0.09, 0.22, { tone: 350, to: 800 }) }
      else if (what === 'squeak') { burst(place, 0.12, 0.11, 0, { tone: 520, to: 880 }); burst(place, 0.1, 0.14, 0.13, { tone: 760, to: 480 }) }
      else {
        // A cable's plug clicking home, or its latch let go.
        play('tick', 0.7, place, what === 'plug' ? 0.08 : 0)
        burst(place, 0.1, 0.07, what === 'plug' ? 0 : 0.05, { noise: what === 'plug' ? 1400 : 900, q: 2 })
      }
      window.setTimeout(() => place.disconnect(), 3200)
    },
    choose,
    loop,
    /** A made sound, once, from a place. */
    made(sound: string, at: Point, level = 1) {
      start()
      const made = MadeSounds[sound](ctx!), gain = new GainNode(ctx!, { gain: level }), place = from(at, actions)
      made.output.connect(gain).connect(place)
      gain.connect(room)
      made.start()
      window.setTimeout(() => { gain.disconnect(); place.disconnect() }, 5000)
    },
    /** Which of the place's noises have stopped. They wind down and up over a few seconds. */
    silence(which: (at: Point) => boolean) {
      stopped = which
      for (const bed of running) bed.gain.gain.setTargetAtTime(which(bed.at) ? 0 : 1, ctx!.currentTime, 1.4)
    },
    dispose() {
      unhear()
      for (const t of timers) window.clearTimeout(t)
      for (const l of on.values()) l.made?.stop(0.05)
      on.clear()
      window.removeEventListener('pointerdown', start)
      window.removeEventListener('keydown', start)
      window.removeEventListener('keydown', key)
      player.dispose()
      window.removeEventListener('keydown', typed, true)
      document.removeEventListener('visibilitychange', hidden)
      void ctx?.close()
      ctx = undefined
    },
  }
}
