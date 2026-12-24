/**
 * Who has the keyboard and mouse in the office: exactly one of these. The mouse lock, keys, clicks, crosshair and HUD
 * all follow it. A screen is a terminal or any panel over the office; paused is when the mouse is not held.
 */
export type Input = 'walking' | 'screen' | 'phone' | 'paused'

export const inputOf = ({ screen, phone, locked }: { screen: boolean; phone?: boolean; locked: boolean }): Input =>
  screen ? 'screen' : phone ? 'phone' : locked ? 'walking' : 'paused'
