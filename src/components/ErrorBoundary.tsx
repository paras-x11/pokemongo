import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
  /** Changing this value clears a shown error (pass the page address so Back/links recover). */
  resetKey?: string
}

interface State {
  failed: boolean
}

/**
 * Without this, one error while drawing a page removes the whole site and leaves a blank screen.
 * With it, the visitor sees a message and a Reload button, and moving to another page recovers.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Page error:', error.message, info.componentStack)
  }

  componentDidUpdate(prev: Props) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false })
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="grid min-h-[60vh] place-items-center px-6 text-center">
        <div className="max-w-sm space-y-4">
          <h1 className="text-xl font-extrabold">Something went wrong</h1>
          <p className="text-sm text-muted-foreground">
            This page could not be shown. Reloading usually fixes it.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex h-11 cursor-pointer items-center justify-center rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground"
          >
            Reload
          </button>
        </div>
      </div>
    )
  }
}
