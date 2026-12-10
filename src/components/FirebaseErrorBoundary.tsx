import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  message: string
}

export class FirebaseErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Gözlənilməz xəta baş verdi.',
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary:', error, info)
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    let friendly = 'Tətbiqdə müvəqqəti əlaqə xətası baş verdi.'
    if (this.state.message.includes('Missing or insufficient permissions')) {
      friendly = 'Məlumatlara giriş icazəsi yoxdur. Hesabınıza yenidən daxil olun.'
    } else if (this.state.message.includes('offline')) {
      friendly = 'İnternet və ya verilənlər bazası əlaqəsi kəsilib.'
    }

    return (
      <div className="min-h-screen bg-[#041a13] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-[#0b3f30]/90 border border-amber-400/35 p-6 text-center space-y-4 shadow-2xl">
          <div className="text-xl font-black text-amber-300">DOMINO PRO</div>
          <p className="text-sm text-emerald-100/90 leading-relaxed">{friendly}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-[#052219] font-extrabold text-sm cursor-pointer"
          >
            Səhifəni yenilə
          </button>
        </div>
      </div>
    )
  }
}
