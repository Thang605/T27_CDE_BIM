import { Component, type ReactNode, type ErrorInfo } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  error: Error | null
}

/**
 * Error Boundary — Catches unhandled React errors and shows a recovery UI
 * instead of a blank white screen.
 */
export default class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[ErrorBoundary] Uncaught error:', error, errorInfo)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--bg-primary, #0a0e1a)',
          color: 'var(--text-primary, #f1f5f9)',
          fontFamily: "var(--font-sans, 'Be Vietnam Pro', sans-serif)",
        }}>
          <div style={{
            textAlign: 'center',
            maxWidth: 480,
            padding: 40,
            background: 'var(--bg-card, rgba(17, 24, 39, 0.8))',
            border: '1px solid var(--border-primary, rgba(255, 255, 255, 0.08))',
            borderRadius: 16,
          }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>⚠️</div>
            <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>
              Đã xảy ra lỗi
            </h2>
            <p style={{ fontSize: 14, color: 'var(--text-secondary, #94a3b8)', marginBottom: 20 }}>
              Ứng dụng gặp sự cố không mong muốn. Vui lòng tải lại trang.
            </p>
            {this.state.error && (
              <pre style={{
                fontSize: 12,
                color: 'var(--color-danger, #ef4444)',
                background: 'rgba(239, 68, 68, 0.1)',
                padding: '12px 16px',
                borderRadius: 8,
                textAlign: 'left',
                overflow: 'auto',
                maxHeight: 120,
                marginBottom: 20,
              }}>
                {this.state.error.message}
              </pre>
            )}
            <button
              onClick={() => window.location.reload()}
              style={{
                padding: '10px 24px',
                background: 'var(--color-primary, #3b82f6)',
                color: 'white',
                border: 'none',
                borderRadius: 6,
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer',
                fontFamily: "var(--font-sans, 'Be Vietnam Pro', sans-serif)",
              }}
            >
              Tải lại trang
            </button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
