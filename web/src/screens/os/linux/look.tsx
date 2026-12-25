/** The Linux look of the shared desktop: `<Shell {...linuxDesktopLook} />`, or `{...linuxLook({ dark: true })}`. */
import { LINUX_MOTION } from './motion'
import { LinuxTray } from './Tray'
import { LinuxWallpaper } from './Wallpaper'
import './theme.css'
import './panel.css'
import './apps.css'
import type { Tray } from '../Shell'

export const linuxLook = ({ dark }: { dark?: boolean } = {}) => ({
  look: 'os-linux',
  manage: { spaces: 4, gap: 14 },
  motion: LINUX_MOTION,
  wallpaper: <LinuxWallpaper darkFirst={dark} />,
  tray: (parts: Tray) => <LinuxTray {...parts} darkFirst={dark} />,
})
export const linuxDesktopLook = linuxLook()
