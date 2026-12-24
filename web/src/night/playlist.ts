/** The optional music of the night office and the 3D places: which tracks, in what order, and how each begins and ends. */

/** A new track is one line here. It is fetched only when its turn comes. */
export const tracks = [
  '/night/music/track-1.ogg',
  '/night/music/track-2.ogg',
  '/night/music/track-3.ogg',
  '/night/music/track-4.ogg',
  '/night/music/track-5.ogg',
  '/night/music/track-6.ogg',
]

/** Seconds of quiet between two tracks, and of the soft start and end of each. */
const quiet = [20, 40], soft = 3

/** Mixed order: every track once, then all mixed again, and never the same one twice in a row. */
export function mixed(count: number, random = Math.random) {
  let bag: number[] = [], last = -1
  return () => {
    if (!bag.length) {
      bag = Array.from({ length: count }, (_, i) => i)
      for (let i = count - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1))
        ;[bag[i], bag[j]] = [bag[j], bag[i]]
      }
      if (count > 1 && bag[0] === last) bag.push(bag.shift()!)
    }
    return (last = bag.shift()!)
  }
}

/** How loud, from 0 to 1, this far into a track. */
const swell = (at: number, length: number) => Math.max(0, Math.min(1, at / soft, Number.isFinite(length) ? (length - at) / soft : 1))

export type Music = ReturnType<typeof createMusic>

export function createMusic(onTrack: (index: number) => void = () => {}) {
  const next = mixed(tracks.length)
  let player: HTMLAudioElement | undefined, track = next(), wanted = false, volume = 0
  let resting: number | undefined, fading: number | undefined

  const level = () => { if (player) player.volume = volume * swell(player.currentTime, player.duration) }
  const still = () => {
    window.clearInterval(fading)
    fading = undefined
  }
  const stopResting = () => {
    window.clearTimeout(resting)
    resting = undefined
  }
  const go = () => {
    if (!wanted) return
    if (!player) {
      player = new Audio(tracks[track])
      player.onplay = () => {
        still()
        fading = window.setInterval(level, 100)
      }
      player.onpause = still
      player.onended = () => {
        still()
        player!.src = tracks[(track = next())]
        resting = window.setTimeout(() => {
          resting = undefined
          onTrack(track)
          go()
        }, (quiet[0] + Math.random() * (quiet[1] - quiet[0])) * 1000)
      }
      onTrack(track)
    }
    level()
    // Refused without a gesture; the next one tries again.
    if (player.paused) void player.play().catch(() => {})
  }

  return {
    /** Whether it should be heard just now, and how loud. Turned off and on again, it does not wait out a quiet. */
    set(on: boolean, loudness: number) {
      wanted = on
      volume = loudness
      if (!on) {
        if (resting !== undefined) {
          stopResting()
          onTrack(track)
        }
        player?.pause()
      } else if (resting === undefined) go()
    },
    /** Picked by hand, so it starts at once. */
    skip() {
      stopResting()
      track = next()
      if (player) player.src = tracks[track]
      onTrack(track)
      go()
    },
    progress: () => (player?.duration ? player.currentTime / player.duration : 0),
    dispose() {
      wanted = false
      stopResting()
      still()
      player?.pause()
      player = undefined
    },
  }
}
