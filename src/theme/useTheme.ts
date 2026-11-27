import { useSyncExternalStore } from 'react';
import { getTheme, subscribeTheme } from './theme.ts';
import type { Theme } from './resolve.ts';

export function useTheme(): Theme {
  return useSyncExternalStore(subscribeTheme, getTheme, getTheme);
}
