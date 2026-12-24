// node bench/start-level.mjs   Which level each kind of graphics chip starts at.
import assert from 'node:assert/strict'
import { startingLevel } from '../src/night/quality.ts'
const cases = {
  'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Ti SUPER Direct3D11)': 'high',
  'ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11)': 'high',
  'ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11)': 'high',
  'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)': 'medium',
  'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)': 'medium',
  'ANGLE (Intel, Intel(R) Arc(TM) Graphics Direct3D11)': 'medium',
  'ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11)': 'medium',
  'ANGLE (AMD, AMD Radeon(TM) RX Vega 10 Graphics Direct3D11)': 'medium',
  'ANGLE (AMD, AMD Radeon 780M Graphics Direct3D11)': 'medium',
  'ANGLE (Apple, ANGLE Metal Renderer: Apple M2)': 'medium',
  'WebKit WebGL': 'medium',
  'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)': 'low',
}
for (const [chip, level] of Object.entries(cases)) assert.equal(startingLevel(chip), level, chip)
console.log('starting levels: all checks pass')
