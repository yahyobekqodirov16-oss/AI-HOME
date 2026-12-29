import { Component, lazy, Suspense, type ComponentProps, type ReactNode } from 'react';
import { Spinner } from './Button.js';

const Room3D = lazy(() => import('./Room3D.js'));

/** The 3D part is a separate download, so a lost connection must not break the page. */
class LoadGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? (
      <p className="error">3D ko‘rinish yuklanmadi. Internetni tekshirib, ilovani qayta oching.</p>
    ) : (
      this.props.children
    );
  }
}
export const Lazy3D = (props: ComponentProps<typeof Room3D>) => (
  <LoadGuard>
    <Suspense
      fallback={
        <div className="room3d loading">
          <Spinner />
        </div>
      }
    >
      <Room3D {...props} />
    </Suspense>
  </LoadGuard>
);
