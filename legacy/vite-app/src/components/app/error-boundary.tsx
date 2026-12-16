import { Component, type ReactNode } from 'react'
import ErrorBlock from '@/components/ui/error-3'

/**
 * Catches a screen that fails to draw and shows a "Something went wrong" page instead of a blank app.
 * React reports the error through createRoot's onCaughtError (main.tsx → lib/errors.ts).
 * Changing `resetKey` (e.g. switching tabs) clears the error.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: unknown }, { error: unknown; key?: unknown }> {
  state: { error: unknown; key?: unknown } = { error: null }

  static getDerivedStateFromError(error: unknown) {
    return { error }
  }

  static getDerivedStateFromProps(props: { resetKey?: unknown }, state: { error: unknown; key?: unknown }) {
    if (props.resetKey !== state.key) return { error: null, key: props.resetKey }
    return null
  }

  render() {
    if (!this.state.error) return this.props.children
    return <ErrorBlock onRetry={() => this.setState({ error: null })} onReload={() => location.reload()} />
  }
}
