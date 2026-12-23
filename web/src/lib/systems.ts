/**
 * The operating systems the app teaches. Everything under the main tabs belongs to the current one, which is a saved
 * preference. One can be chosen once the server says it has content.
 */
export const systems = [
  { id: 'linux', name: 'Linux', note: 'Simulated, or on your own VM with systemd' },
  { id: 'windows', name: 'Windows Server', note: 'Planned' },
] as const
