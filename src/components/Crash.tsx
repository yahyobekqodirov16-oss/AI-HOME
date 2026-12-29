import { Component, type ReactNode } from 'react';

/** Last resort: a readable screen instead of a white page. Plain elements only, the UI kit may be what failed. */
export class Crash extends Component<{ children: ReactNode }, { error: string | null }> {
  override state = { error: null };
  static getDerivedStateFromError(error: unknown) {
    return { error: (error instanceof Error ? error.message : String(error)).slice(0, 120) || 'noma’lum' };
  }
  override render() {
    if (this.state.error === null) return this.props.children;
    return (
      <div className="app center">
        <div className="card stack">
          <p>Ilovada xatolik yuz berdi. Kataloglaringiz saqlangan.</p>
          <p className="muted words">Xato kodi: {this.state.error}</p>
          <button type="button" className="plain-button" onClick={() => window.location.replace('/')}>
            Qayta ochish
          </button>
        </div>
      </div>
    );
  }
}
