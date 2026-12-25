import { Component, type ReactNode } from 'react'
import { Alert, Button } from './ui'

/** Says so when a page cannot be loaded or drawn, where there would otherwise be an empty window. */
export default class PageFailure extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main id="main" className="mx-auto max-w-5xl p-8">
        <Alert>This page could not be shown. Your saved work is safe. Reload the page to try again.</Alert>
        <Button className="mt-3" onClick={() => location.reload()}>Reload</Button>
      </main>
    )
  }
}
