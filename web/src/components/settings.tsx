import { motion } from 'motion/react'
import { useId } from 'react'
import { NavLink } from 'react-router'
import { cn } from './ui'

const tabs = [
  { to: '/settings', label: 'General' },
  { to: '/settings/appearance', label: 'Appearance' },
  { to: '/settings/advanced', label: 'Advanced' },
]

export function SettingsTabs() {
  return (
    <nav aria-label="Settings" className="flex gap-5">
      {tabs.map((tab) => (
        <NavLink key={tab.to} to={tab.to} end className={({ isActive }) =>
          cn('relative pb-1.5 font-semibold', isActive ? 'text-ink' : 'text-muted hover:text-ink')}>
          {({ isActive }) => (
            <>
              {tab.label}
              {isActive && <motion.span layoutId="settings-tab" className="absolute inset-x-0 bottom-0 h-[3px] bg-accent" transition={{ duration: 0.2 }} />}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

/** A short row of mutually exclusive options, all visible at once. Native radios keep the keyboard behaviour. */
export function Choice<T extends string | number>({ legend, value, options, onChange }:
  { legend: string; value: T; options: { value: T; label: string; swatch?: string }[]; onChange: (value: T) => void }) {
  // Two groups may share a legend, and radios of one name would then clear each other.
  const name = useId()
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <label key={option.value} className={cn(
            'relative flex cursor-pointer items-center gap-2 transition-colors rounded-[3px] border px-3 py-1 text-[0.9375rem] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent',
            option.value === value ? 'border-ink bg-sunk font-semibold' : 'border-line text-muted hover:border-rule hover:text-ink')}>
            <input type="radio" className="sr-only" name={name} checked={option.value === value} onChange={() => onChange(option.value)} />
            {option.swatch && <span aria-hidden className="h-3 w-3" style={{ background: option.swatch }} />}
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function Toggle({ label, help, checked, onChange }: { label: string; help?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" className="mt-1" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block font-semibold">{label}</span>
        {help && <span className="block text-sm text-muted">{help}</span>}
      </span>
    </label>
  )
}
