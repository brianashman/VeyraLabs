import { softwareOnly } from '../night/quality'

/** Whether 3D is drawn by a graphics card, by the processor, or not at all. */
export type Drawing = 'card' | 'software' | 'none'

export function drawing(canvas: () => HTMLCanvasElement = () => document.createElement('canvas')): Drawing {
  // With this flag a browser gives nothing where it would have to draw slowly, in software.
  const fast = canvas().getContext('webgl2', { failIfMajorPerformanceCaveat: true })
  const gl = fast ?? canvas().getContext('webgl2')
  if (!gl) return 'none'
  const named = gl.getExtension('WEBGL_debug_renderer_info')
  const chip = String(gl.getParameter(named ? named.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return !fast || softwareOnly(chip) ? 'software' : 'card'
}

/** How to turn hardware acceleration on in the browser that is being used. A page cannot open these addresses. */
export function acceleration(agent: string): { browser: string; address?: string; steps: string[] } {
  const chromium = (browser: string, scheme: string) => ({ browser, address: `${scheme}://settings/system`,
    steps: ['Copy the address below, paste it into the address bar and press Enter.', 'Turn on “Use graphics acceleration when available”.', `Restart ${browser}.`] })
  if (/Edg\//.test(agent)) return chromium('Edge', 'edge')
  if (/Firefox\//.test(agent)) return { browser: 'Firefox', address: 'about:preferences',
    steps: ['Copy the address below, paste it into the address bar and press Enter.', 'Under Performance, clear “Use recommended performance settings”, then tick “Use hardware acceleration when available”.', 'Restart Firefox.'] }
  if (/Chrome\//.test(agent)) return chromium('Chrome', 'chrome')
  return { browser: 'your browser', steps: ['Turn on hardware or graphics acceleration in the browser’s settings.', 'Restart the browser.'] }
}
