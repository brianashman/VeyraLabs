/**
 * The screens in the office. A device is a list of apps; an app is written once in Screen.tsx and shows the same
 * simulated servers wherever it appears. A new screen is an entry here and a thing in things.ts.
 */
import type { DeviceId } from './things'

export const apps = {
  alerts: 'Alerts', tickets: 'Tickets', status: 'Status', services: 'Services', logs: 'Logs', disk: 'Disks', ports: 'Ports', terminal: 'Terminal', security: 'Security',
}
export type AppId = keyof typeof apps

export const devices: Record<DeviceId, { name: string; apps: AppId[] }> = {
  laptop: { name: 'On-call laptop', apps: ['alerts', 'tickets', 'security', 'terminal'] },
  monitor: { name: 'Monitoring screens', apps: ['alerts', 'logs', 'tickets', 'terminal'] },
  console: { name: 'Server console', apps: ['terminal', 'status', 'services', 'logs', 'disk', 'ports'] },
  switch: { name: 'Network switch', apps: ['ports', 'alerts'] },
}

/** What is open: a device, one of its apps, and the server that app is looking at. */
export type Open = { device: DeviceId; app: AppId; server: string }
