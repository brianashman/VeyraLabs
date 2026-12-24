import type * as Three from 'three'
type Traced = Three.Group & { userData: { setState: (state: 'off' | 'tone' | 'signalStrong' | 'short') => void } }
declare function createCableTracer(three: typeof Three): { probe: Traced; sender: Three.Group }
export default createCableTracer
