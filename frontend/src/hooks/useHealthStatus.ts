import { useCallback, useEffect, useState } from 'react';
import { fetchHealthStatus } from '../api/health.api';
import type { HealthStatus } from '../types/health.types';

export type HealthCheckState =
  { phase: 'checking' } | { phase: 'reachable'; health: HealthStatus } | { phase: 'unreachable' };

async function loadHealthState(): Promise<HealthCheckState> {
  try {
    const health = await fetchHealthStatus();
    return { phase: 'reachable', health };
  } catch {
    return { phase: 'unreachable' };
  }
}

/** Loads the backend health status on mount and lets the page re-check on demand. */
export function useHealthStatus() {
  const [state, setState] = useState<HealthCheckState>({ phase: 'checking' });

  useEffect(() => {
    let isMounted = true;
    void loadHealthState().then((nextState) => {
      if (isMounted) setState(nextState);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const checkHealth = useCallback(async () => {
    setState({ phase: 'checking' });
    setState(await loadHealthState());
  }, []);

  return { state, checkHealth };
}
