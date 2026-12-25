/**
 * A lamp that does not reach a spot on a surface costs next to nothing there. The drawing library works out how a
 * surface shines under every lamp of the room, on every pixel, and then multiplies by the nothing that arrives from a
 * lamp out of reach or out of its cone. Skipping that sum leaves the picture exactly as it was.
 *
 * Import it before the first shader is built.
 */
import * as THREE from 'three'

const shine = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );'

const chunk = THREE.ShaderChunk.lights_fragment_begin
// Only the two loops over lamps with a reach: the first two places the sum is made.
const loops = chunk.indexOf('#if ( NUM_POINT_LIGHTS > 0 )'), rest = chunk.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )')
let found = 0
const skip = (part: string) => part.replace(shine, () => (found++, `if ( directLight.visible ) ${shine}`))
if (loops >= 0 && rest > loops) {
  const after = chunk.indexOf('#endif', chunk.indexOf('#pragma unroll_loop_end', rest))
  THREE.ShaderChunk.lights_fragment_begin = chunk.slice(0, loops) + skip(chunk.slice(loops, rest)) + skip(chunk.slice(rest, after)) + chunk.slice(after)
}
/** False if a newer library no longer reads as expected, which a test notices. */
export const lean = found === 2
