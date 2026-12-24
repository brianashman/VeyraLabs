/**
 * The least a 3D place can draw, for tools and tests that do not look at the picture: tiny, no glow or contact shading,
 * and one frame in six. Only a tool's own throwaway browser sets this key; it is not a setting and no saved setting changes.
 */
export const KEY = 'veyralabs.thrifty'
export const thrifty = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }

/** Says whether this frame is one to draw. Everything else in the frame still happens. */
export const everySoOften = () => {
  let frame = 0
  return () => !thrifty() || frame++ % 6 === 0
}
