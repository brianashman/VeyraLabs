export type MadeSound = { output: GainNode; start: () => void; stop: (fadeSeconds?: number) => void; set: (name: string, value: number) => void }
declare const MadeSounds: Record<string, (context: BaseAudioContext) => MadeSound>
export default MadeSounds
