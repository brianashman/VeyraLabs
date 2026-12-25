<<<<<<< HEAD
/** The Linux look of the shared desktop: `<Shell {...linuxDesktopLook} />`. */
=======
/** The Linux look of the shared desktop: `<Shell {...linuxDesktopLook} />`, or `{...linuxLook({ dark: true })}`. */
import { LINUX_MOTION } from './motion'
>>>>>>> 643cb0632af512c2afa5ad853a6af020812e001c
import { LinuxTray } from './Tray'
import { LinuxWallpaper } from './Wallpaper'
import './theme.css'
import './panel.css'
import type { Tray } from '../Shell'

<<<<<<< HEAD
export const linuxDesktopLook = {
  look: 'os-linux',
  wallpaper: <LinuxWallpaper />,
  tray: (parts: Tray) => <LinuxTray {...parts} />,
}
=======
export const linuxLook = ({ dark }: { dark?: boolean } = {}) => ({
  look: 'os-linux',
  motion: LINUX_MOTION,
  wallpaper: <LinuxWallpaper />,
  tray: (parts: Tray) => <LinuxTray {...parts} darkFirst={dark} />,
})
export const linuxDesktopLook = linuxLook()
>>>>>>> 643cb0632af512c2afa5ad853a6af020812e001c
