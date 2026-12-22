import { useState } from 'react'
import AiSettingsCard from '../components/AiSettingsCard'
import CopyButton from '../components/CopyButton'
import { WELCOME_KEY } from '../components/GettingStarted'
import { Choice, SettingsTabs } from '../components/settings'
import { Button, Page, Section } from '../components/ui'
import VmLimitsSection from '../components/VmLimitsSection'
import { useApi, type SystemStatus } from '../lib/api'
import { defaults, usePrefs } from '../lib/prefs'

export default function AdvancedSettingsPage() {
  const { prefs, set } = usePrefs()
  const system = useApi<SystemStatus>('/api/system')
  const [notice, setNotice] = useState('')

  return (
    <Page title="Settings" subtitle="Things you will rarely need to change." actions={<SettingsTabs />}>
      <AiSettingsCard advanced />

      <VmLimitsSection />

      <Section title="Terminal history" fold={{ id: 'advanced.history', summary: `${prefs.terminalScrollback.toLocaleString()} lines kept` }}>
        <Choice legend="Lines kept for scrolling back" value={prefs.terminalScrollback} onChange={(terminalScrollback) => set({ terminalScrollback })}
          options={[1000, 5000, 20000, 50000].map((value) => ({ value, label: value.toLocaleString() }))} />
        <p className="mt-2 text-sm text-muted">Applies the next time a terminal opens. More lines use more memory.</p>
      </Section>

      <Section title="Reset" fold={{ id: 'advanced.reset', summary: 'Restore defaults, or show getting started again' }}>
        <div className="space-y-4">
          <div>
            <Button variant="secondary" onClick={() => { set(defaults); setNotice('Appearance and terminal settings are back to their defaults.') }}>Restore default appearance</Button>
            <p className="mt-1 text-sm text-muted">Theme, reading, exercise screen, terminal and motion. AI and lab settings are not touched.</p>
          </div>
          <div>
            <Button variant="secondary" onClick={() => { localStorage.removeItem(WELCOME_KEY); setNotice('The getting started list is on Today again, until its steps are done.') }}>Show getting started again</Button>
          </div>
          {notice && <p role="status" className="note text-good [--note:var(--good)]">{notice}</p>}
        </div>
      </Section>

      <Section title="Your data" fold={{ id: 'advanced.data', summary: 'Where VeyraLabs keeps its files' }}>
        {system.data ? (
          <p className="flex flex-wrap items-center gap-x-2 text-muted">
            Data folder: <code className="min-w-0 break-all">{system.data.dataDirectory}</code>
            <CopyButton text={system.data.dataDirectory} what="data folder path" />
          </p>
        ) : <p className="text-muted">{system.error || 'Loading…'}</p>}
      </Section>
    </Page>
  )
}
