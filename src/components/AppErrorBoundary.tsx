import { Component, type ErrorInfo, type ReactNode } from 'react'
import { downloadEmergencyBackup } from '../lib/emergencyBackup'

type State = { crashed: boolean; message: string }

/** Catches a crash while drawing the app and shows a calm screen instead of a blank page. It never touches saved data. */
export class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { crashed: false, message: '' }

  static getDerivedStateFromError(): Partial<State> {
    return { crashed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Leftly crashed while drawing the screen', error, info.componentStack)
  }

  private async saveBackup() {
    try {
      const file = await downloadEmergencyBackup()
      const damaged = file.damagedKeys.length > 0 ? ' Some saved data looked damaged; the raw copy is included.' : ''
      this.setState({ message: `Backup created as ${file.filename}. Save it somewhere outside this phone, like Google Drive or your email.${damaged}` })
    } catch {
      this.setState({ message: 'Backup not saved. It may have been cancelled. Your saved data was not changed. Try Reload, then Data & backup.' })
    }
  }

  render() {
    if (!this.state.crashed) return this.props.children
    return (
      <main className="leftly-page">
        <div className="mx-auto grid min-h-screen w-full max-w-md content-center gap-4 px-4 py-8">
          <h1 className="text-xl font-semibold text-white">Something went wrong</h1>
          <p className="text-sm leading-6 text-slate-300">
            Leftly hit a problem and could not show this screen. Your budget is still saved on this device. Save a backup
            file first to be safe, then reload.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="button-primary w-full sm:w-auto" onClick={() => void this.saveBackup()}>
              Save a backup file
            </button>
            <button type="button" className="button-secondary w-full sm:w-auto" onClick={() => window.location.reload()}>
              Reload
            </button>
          </div>
          {this.state.message ? (
            <p role="status" className="text-sm leading-6 text-slate-300">
              {this.state.message}
            </p>
          ) : null}
        </div>
      </main>
    )
  }
}
