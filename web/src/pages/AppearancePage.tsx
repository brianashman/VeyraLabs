import { Choice, SettingsTabs, Toggle } from '../components/settings'
import { Page, Section } from '../components/ui'
import { usePrefs } from '../lib/prefs'
import { terminalSchemes } from '../lib/terminal'

// Swatches show each accent as it looks on light paper.
const accents = [
  { value: 'aurora', label: 'Pine', swatch: '#1f5c46' },
  { value: 'ocean', label: 'Ink blue', swatch: '#22508a' },
  { value: 'ember', label: 'Rust', swatch: '#95421f' },
  { value: 'ochre', label: 'Ochre', swatch: '#755200' },
  { value: 'slate', label: 'Graphite', swatch: '#3d4650' },
] as const

const label = (value: string) => value[0].toUpperCase() + value.slice(1)

export default function AppearancePage() {
  const { prefs, set } = usePrefs()
  const terminal = terminalSchemes[prefs.terminalColours] ?? terminalSchemes.dark

  return (
    <Page title="Settings" subtitle="Changes apply at once and are kept in this browser." actions={<SettingsTabs />}>
      <Section title="Colour" fold={{ id: 'appearance.colour', defaultOpen: true, summary: `${label(prefs.theme)} · ${accents.find((a) => a.value === prefs.accent)?.label}` }}>
        <div className="space-y-4">
          <Choice legend="Theme" value={prefs.theme} onChange={(theme) => set({ theme })}
            options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }, { value: 'sepia', label: 'Sepia' }, { value: 'system', label: 'Match system' }]} />
          <Choice legend="Accent" value={prefs.accent} onChange={(accent) => set({ accent })} options={[...accents]} />
          <Toggle label="Higher contrast" help="Darker secondary text and stronger rules." checked={prefs.highContrast} onChange={(highContrast) => set({ highContrast })} />
          <Choice legend="Mouse pointer" value={prefs.pointer} onChange={(pointer) => set({ pointer })}
            options={[{ value: 'lab', label: 'VeyraLabs' }, { value: 'system', label: 'System' }]} />
        </div>
      </Section>

      <Section title="Reading" fold={{ id: 'appearance.reading', summary: `${label(prefs.textSize)} text · ${prefs.readingFace === 'serif' ? 'Serif' : 'Sans serif'} · ${label(prefs.lineSpacing)} spacing` }}>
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

      <Section title="Exercise screen" fold={{ id: 'appearance.exercise', summary: `Worksheet ${prefs.worksheetSide}, ${prefs.worksheetWidth} · Timer ${prefs.showTimer ? 'shown' : 'hidden'}` }}>
        <div className="space-y-4">
          <Choice legend="Worksheet position" value={prefs.worksheetSide} onChange={(worksheetSide) => set({ worksheetSide })}
            options={[{ value: 'left', label: 'Left of the terminal' }, { value: 'right', label: 'Right of the terminal' }]} />
          <Choice legend="Worksheet width" value={prefs.worksheetWidth} onChange={(worksheetWidth) => set({ worksheetWidth })}
            options={[{ value: 'narrow', label: 'Narrow' }, { value: 'standard', label: 'Standard' }, { value: 'wide', label: 'Wide' }]} />
          <Toggle label="Show the timer" help="Time is still recorded when it is hidden." checked={prefs.showTimer} onChange={(showTimer) => set({ showTimer })} />
        </div>
      </Section>

      <Section title="Terminal" fold={{ id: 'appearance.terminal', summary: `${terminal.name} · ${prefs.terminalFontSize} px · ${label(prefs.terminalCursor)} cursor` }}>
        <div className="space-y-4">
          <Choice legend="Colours" value={prefs.terminalColours} onChange={(terminalColours) => set({ terminalColours })}
            options={(['dark', 'light', 'contrast'] as const).map((value) => ({ value, label: terminalSchemes[value].name, swatch: terminalSchemes[value].theme.background }))} />
          <Choice legend="Text size" value={prefs.terminalFontSize} onChange={(terminalFontSize) => set({ terminalFontSize })}
            options={[12, 13.5, 15, 17].map((value) => ({ value, label: `${value} px` }))} />
          <Choice legend="Cursor" value={prefs.terminalCursor} onChange={(terminalCursor) => set({ terminalCursor })}
            options={[{ value: 'block', label: 'Block' }, { value: 'bar', label: 'Bar' }, { value: 'underline', label: 'Underline' }]} />
          <Toggle label="Blinking cursor" checked={prefs.terminalBlink} onChange={(terminalBlink) => set({ terminalBlink })} />
          <pre aria-label="Terminal preview" className="overflow-x-auto border border-line p-3 font-mono"
            style={{ background: terminal.theme.background, color: terminal.theme.foreground, fontSize: prefs.terminalFontSize }}>
            {'student@server:~$ systemctl status veyra-inventory\nActive: failed (Result: exit-code)'}
          </pre>
        </div>
      </Section>

      <Section title="Scrolling" fold={{ id: 'appearance.scrolling', summary: `${prefs.scrolling === 'smooth' ? `Smooth, ${{ light: 'short', medium: 'medium', heavy: 'long' }[prefs.scrollFeel]} glide` : 'Standard'} · Back to top ${prefs.backToTop ? 'on' : 'off'}` }}>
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

      <Section title="Motion" fold={{ id: 'appearance.motion', summary: `${prefs.reduceMotion ? 'Reduced' : 'Full'} motion · Celebrations ${prefs.celebrations ? 'on' : 'off'}` }}>
        <div className="space-y-4">
          <Toggle label="Reduce motion" checked={prefs.reduceMotion} onChange={(reduceMotion) => set({ reduceMotion })} />
          <Toggle label="Celebrate solved problems" checked={prefs.celebrations} onChange={(celebrations) => set({ celebrations })} />
        </div>
      </Section>
    </Page>
  )
}
