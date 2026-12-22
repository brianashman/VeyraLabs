import { Page, Section } from '../components/ui'

export default function ExamplePage() {
  return (
    <Page title="My page" subtitle="Change these words and save.">
      <Section title="A section">
        <p className="reading">Put anything here.</p>
      </Section>
    </Page>
  )
}
