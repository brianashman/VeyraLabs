import TabsSetting from '../components/TabsSetting'
import { Choice, SettingsTabs, Toggle } from '../components/settings'
import { Page, Section } from '../components/ui'
import { usePrefs } from '../lib/prefs'
import { terminalScheme } from '../lib/terminal'
import { themeIds, themes, type ThemeId } from '../lib/themes'

// Swatches show each accent as it looks on light paper.
const accents = [
  { value: 'aurora', label: 'Pine', swatch: '#1f5c46' },
  { value: 'ocean', label: 'Ink blue', swatch: '#22508a' },
  { value: 'ember', label: 'Rust', swatch: '#95421f' },
  { value: 'ochre', label: 'Ochre', swatch: '#755200' },
  { value: 'slate', label: 'Graphite', swatch: '#3d4650' },
] as const

export default function AppearancePage() {
  const { prefs, set, theme } = usePrefs()
  const terminal = terminalScheme(prefs.terminalColours, theme)
  const system = prefs.theme === 'system'
  const group = (scheme: 'light' | 'dark') => (
    <Choice legend={system ? `When your system is ${scheme}` : scheme === 'light' ? 'Light themes' : 'Dark themes'}
      value={system ? prefs[`${scheme}Theme`] : theme}
      onChange={(id: ThemeId) => set(system ? { [`${scheme}Theme`]: id } : { theme: id })}
      options={themeIds.filter((id) => themes[id].scheme === scheme).map((id) => ({ value: id, label: themes[id].name, swatch: themes[id].paper }))} />
  )

  return (
    <Page title="Settings" subtitle="Changes apply at once and are saved with your Veyra Labs data." actions={<SettingsTabs />}>
      <Section title="Colour">
        <div className="space-y-4">
          {group('light')}
          {group('dark')}
          <Toggle label="Match my system" help="Switches between a light and a dark theme when your computer does." checked={system}
            onChange={(on) => set({ theme: on ? 'system' : theme, ...(on && { [`${themes[theme].scheme}Theme`]: theme }) })} />
          <Choice legend="Accent" value={prefs.accent} onChange={(accent) => set({ accent })} options={[...accents]} />
          <Toggle label="Higher contrast" help="Darker secondary text and stronger rules." checked={prefs.highContrast} onChange={(highContrast) => set({ highContrast })} />
          <Choice legend="Mouse pointer" value={prefs.pointer} onChange={(pointer) => set({ pointer })}
            options={[{ value: 'lab', label: 'Veyra Labs' }, { value: 'system', label: 'System' }]} />
        </div>
      </Section>

      <Section id="tabs" title="Tabs">
        <TabsSetting />
      </Section>

      <Section title="Reading">
        <div className="space-y-4">
          <Choice legend="Text size" value={prefs.textSize} onChange={(textSize) => set({ textSize })}
            options={[{ value: 'small', label: 'Small' }, { value: 'standard', label: 'Standard' }, { value: 'large', label: 'Large' }, { value: 'larger', label: 'Larger' }]} />
          <Choice legend="Typeface for tickets and explanations" value={prefs.readingFace} onChange={(readingFace) => set({ readingFace })}
            options={[{ value: 'serif', label: 'Serif' }, { value: 'sans', label: 'Sans serif' }]} />
          <Choice legend="Line spacing" value={prefs.lineSpacing} onChange={(lineSpacing) => set({ lineSpacing })}
            options={[{ value: 'compact', label: 'Compact' }, { value: 'standard', label: 'Standard' }, { value: 'relaxed', label: 'Relaxed' }]} />
          <figure className="border-l-3 border-accent pl-4">
            <figcaption className="label">Preview</figcaption>
            <p className="reading mt-1">The service stopped answering after last night's maintenance window. Find the cause, repair it so that it survives a reboot, then explain what was wrong.</p>
          </figure>
        </div>
      </Section>

      <Section title="Exercise screen">
        <div className="space-y-4">
          <Choice legend="Worksheet position" value={prefs.worksheetSide} onChange={(worksheetSide) => set({ worksheetSide })}
            options={[{ value: 'left', label: 'Left of the terminal' }, { value: 'right', label: 'Right of the terminal' }]} />
          <Choice legend="Worksheet width" value={prefs.worksheetWidth} onChange={(worksheetWidth) => set({ worksheetWidth })}
            options={[{ value: 'narrow', label: 'Narrow' }, { value: 'standard', label: 'Standard' }, { value: 'wide', label: 'Wide' }]} />
          <Toggle label="Show the timer" help="Time is still recorded when it is hidden." checked={prefs.showTimer} onChange={(showTimer) => set({ showTimer })} />
        </div>
      </Section>

      <Section title="Terminal">
        <div className="space-y-4">
          <Choice legend="Colours" value={prefs.terminalColours} onChange={(terminalColours) => set({ terminalColours })}
            options={(['theme', 'dark', 'light', 'contrast'] as const).map((value) => { const s = terminalScheme(value, theme); return { value, label: s.name, swatch: s.theme.background } })} />
          <Choice legend="Text size" value={prefs.terminalFontSize} onChange={(terminalFontSize) => set({ terminalFontSize })}
            options={[...new Set([12, 13.5, 15, 17, prefs.terminalFontSize])].sort((a, b) => a - b).map((value) => ({ value, label: `${value} px` }))} />
          <Choice legend="Cursor" value={prefs.terminalCursor} onChange={(terminalCursor) => set({ terminalCursor })}
            options={[{ value: 'block', label: 'Block' }, { value: 'bar', label: 'Bar' }, { value: 'underline', label: 'Underline' }]} />
          <Toggle label="Blinking cursor" checked={prefs.terminalBlink} onChange={(terminalBlink) => set({ terminalBlink })} />
          <Toggle label="Suggest as I type (simulated server)" checked={prefs.terminalSuggestions} onChange={(terminalSuggestions) => set({ terminalSuggestions })} />
          <p className="text-sm text-muted">A faint preview that Tab accepts. Real servers have none. Applies to terminals opened from now on.</p>
          <pre tabIndex={0} aria-label="Terminal preview" className="overflow-x-auto border border-line p-3 font-mono"
            style={{ background: terminal.theme.background, color: terminal.theme.foreground, fontSize: prefs.terminalFontSize }}>
            {'student@server:~$ systemctl status veyra-inventory\nActive: failed (Result: exit-code)'}
          </pre>
        </div>
      </Section>

      <Section title="Scrolling">
        <div className="space-y-4">
          <Choice legend="Wheel scrolling" value={prefs.scrolling} onChange={(scrolling) => set({ scrolling })}
            options={[{ value: 'smooth', label: 'Smooth' }, { value: 'native', label: 'Standard' }]} />
          {prefs.scrolling === 'smooth' && (
            <Choice legend="Glide" value={prefs.scrollFeel} onChange={(scrollFeel) => set({ scrollFeel })}
              options={[{ value: 'light', label: 'Short' }, { value: 'medium', label: 'Medium' }, { value: 'heavy', label: 'Long' }]} />
          )}
          <p className="text-sm text-muted">
            {prefs.reduceMotion ? 'Reduce motion is on, so scrolling is standard.' : 'For pages. The terminal, logs and lists inside a page always scroll as usual.'}
          </p>
          <Toggle label="Back to top button" help="Shown once a long page is scrolled well down." checked={prefs.backToTop} onChange={(backToTop) => set({ backToTop })} />
        </div>
      </Section>

      <Section title="Motion">
        <div className="space-y-4">
          <Toggle label="Reduce motion" checked={prefs.reduceMotion} onChange={(reduceMotion) => set({ reduceMotion })} />
          <Toggle label="Celebrate solved problems" checked={prefs.celebrations} onChange={(celebrations) => set({ celebrations })} />
        </div>
      </Section>
    </Page>
  )
}
