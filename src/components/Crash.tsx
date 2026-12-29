import { Component, type ReactNode } from 'react';

/** Last resort: a readable screen instead of a white page. Plain elements only, the UI kit may be what failed. */
export class Crash extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="center">
        <div className="card stack">
          <p>Ilovada xatolik yuz berdi. Kataloglaringiz saqlangan.</p>
          <button type="button" className="plain-button" onClick={() => window.location.replace('/')}>
            Qayta ochish
          </button>
        </div>
      </div>
    );
  }
}
