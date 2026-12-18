import { Component, type ReactNode } from 'react'

/**
 * Pages loaded on demand can fail to arrive: the connection dropped, or a new
 * version was published and the old file is gone. Without this, React would
 * leave the screen blank. Catching errors while rendering still needs a class;
 * React has no hook for it.
 */
export class LoadErrorBoundary extends Component<
  { children: ReactNode; page: string },
  { failed: boolean; page: string }
> {
  state = { failed: false, page: this.props.page }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  /** Going to another page is another chance: do not stay stuck on the error. */
  static getDerivedStateFromProps(
    props: { page: string },
    state: { failed: boolean; page: string },
  ) {
    return props.page === state.page ? null : { failed: false, page: props.page }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="details" role="alert">
        <h1>Não foi possível abrir esta página</h1>
        <p>Confira sua conexão e tente de novo.</p>
        <button
          type="button"
          className="primary-button"
          onClick={() => window.location.reload()}
        >
          Recarregar
        </button>
      </div>
    )
  }
}
