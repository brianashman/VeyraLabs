/** The Linux look of the shared desktop: `<Shell {...linuxDesktopLook} />`. */
import { LinuxTray } from './Tray'
import { LinuxWallpaper } from './Wallpaper'
import './theme.css'
import './panel.css'
import type { Tray } from '../Shell'

export const linuxDesktopLook = {
  look: 'os-linux',
  wallpaper: <LinuxWallpaper />,
  tray: (parts: Tray) => <LinuxTray {...parts} />,
}
