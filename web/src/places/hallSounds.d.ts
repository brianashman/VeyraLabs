export type HallSound = { output: GainNode; start: () => void; stop: (fadeSeconds?: number) => void }
declare const HallSounds: Record<string, (context: AudioContext) => HallSound>
export default HallSounds
