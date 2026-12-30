import { Component, type ErrorInfo, type ReactNode } from 'react'
import { useLocation } from 'react-router'

// B-05: a render error in one page must not blank the whole app (navigation, kill switch and the
// other pages stay usable). The boundary resets when the route changes.
export class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }
  override componentDidCatch(_e: Error, _info: ErrorInfo): void {
    // nothing is sent anywhere; details stay in the browser console only
  }
  override render(): ReactNode {
    return this.state.failed ? (
      <div className="card error" role="alert">
        <b>This page could not be shown.</b>
        <p className="muted">
          The rest of the app still works: use the menu to open another page, or reload this one.
        </p>
      </div>
    ) : (
      this.props.children
    )
  }
}

export function PageErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return <Boundary key={pathname}>{children}</Boundary>
}
