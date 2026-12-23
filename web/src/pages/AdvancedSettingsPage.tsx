import { useState } from 'react'
import AiSettingsCard from '../components/AiSettingsCard'
import ClearData from '../components/ClearData'
import ProgressTransfer from '../components/ProgressTransfer'
import CopyButton from '../components/CopyButton'
import { WELCOME_KEY } from '../components/GettingStarted'
import { Choice, SettingsTabs } from '../components/settings'
import { Button, Page, Section } from '../components/ui'
import VmFoldersSection from '../components/VmFoldersSection'
import VmIdleSection from '../components/VmIdleSection'
import VmLimitsSection from '../components/VmLimitsSection'
import { useApi, type SystemStatus } from '../lib/api'
import { defaults, usePrefs } from '../lib/prefs'

declare const __VERSION__: string

export default function AdvancedSettingsPage() {
  const { prefs, set } = usePrefs()
  const system = useApi<SystemStatus>('/api/system')
  const [notice, setNotice] = useState('')

  return (
    <Page title="Settings" subtitle="Things you will rarely need to change." actions={<SettingsTabs />}>
      <AiSettingsCard advanced />

      <VmFoldersSection />

      <VmLimitsSection />

      <VmIdleSection />

      <Section title="Terminal history">
        <Choice legend="Lines kept for scrolling back" value={prefs.terminalScrollback} onChange={(terminalScrollback) => set({ terminalScrollback })}
          options={[1000, 5000, 20000, 50000].map((value) => ({ value, label: value.toLocaleString() }))} />
        <p className="mt-2 text-sm text-muted">Applies the next time a terminal opens. More lines use more memory.</p>
      </Section>

      <Section title="Reset">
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

      <Section id="data" title="Your data">
        {system.data ? (
          <p className="flex flex-wrap items-center gap-x-2 text-muted">
            Data folder: <code className="min-w-0 break-all">{system.data.dataDirectory}</code>
            <CopyButton text={system.data.dataDirectory} what="data folder path" />
          </p>
        ) : <p className="text-muted">{system.error || 'Loading…'}</p>}
        <div className="my-5"><ProgressTransfer /></div>
        <ClearData />
      </Section>

      <Section id="about" title="About">
        <p className="text-muted">
          Veyra Labs {__VERSION__} is part of the{' '}
          <a className="font-semibold underline" href="https://github.com/vylera" target="_blank" rel="noreferrer">V Suite by Vylera</a>.
        </p>
      </Section>
    </Page>
  )
}
