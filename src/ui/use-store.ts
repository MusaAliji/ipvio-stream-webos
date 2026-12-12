import { useEffect, useState } from 'preact/hooks';
import type { PlaylistStore } from '../data/playlist-store';

/** A function that re-renders the component. */
export function useBump(): () => void {
  const [, set] = useState(0);
  return () => set((n) => n + 1);
}

/** Re-renders on every change of the playlist store. */
export function useStoreUpdates(store: PlaylistStore): void {
  const bump = useBump();
  useEffect(() => store.subscribe(bump), [store]);
}
