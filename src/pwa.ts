import { registerSW } from 'virtual:pwa-register';
import { useApp } from './store/app';

/** Register the service worker. A new version is offered on the home screen, never forced mid-hand. */
export function setupPwa() {
  const update = registerSW({
    immediate: true,
    onNeedRefresh() {
      useApp.setState({ updateReady: () => void update(true) });
    },
  });
}
