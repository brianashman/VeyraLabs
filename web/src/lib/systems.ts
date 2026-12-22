/**
 * The operating systems the app teaches. Everything under the main tabs belongs to the current one. Only Linux works so
 * far; when another does, the current one becomes a saved preference and the server's lists are filtered by it.
 */
export const systems = [
  { id: 'linux', name: 'Linux', note: 'Ubuntu Server, simulated or on your own VM', ready: true },
  { id: 'windows', name: 'Windows Server', note: 'Planned', ready: false },
] as const

export const currentSystem = systems[0]
