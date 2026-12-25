/** The settings for how a desktop looks, for any system's set of wallpapers. */
import { ACCENTS, type Personal, type Wall } from './personal'

export function Appearance({ walls, personal, change }: { walls: Wall[]; personal: Personal; change: (to: Partial<Personal>) => void }) {
  return (
    <div className="os-settings">
      <fieldset>
        <legend>Wallpaper</legend>
        {walls.map(({ id, name, Draw }) => (
          <label key={id} className="os-choice">
            <input type="radio" name="wall" checked={personal.wall === id} onChange={() => change({ wall: id })} />
            <span aria-hidden className="os-sample"><Draw /></span>{name}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Accent color</legend>
        {ACCENTS.map(([id, name]) => (
          <label key={id} className="os-choice">
            <input type="radio" name="accent" checked={personal.accent === id} onChange={() => change({ accent: id })} />
            <span aria-hidden className={`os-dot os-accent-${id}`} />{name}
          </label>
        ))}
      </fieldset>
      <label className="os-switch"><input type="checkbox" checked={personal.dark} onChange={(e) => change({ dark: e.target.checked })} /> Dark windows</label>
    </div>
  )
}
