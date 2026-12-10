import { useEffect, useState } from 'react';

/**
 * Returns `value`, but only once it has stopped changing for `delayMs`.
 * Used for search-as-you-type: typing "react" sends 1 request, not 5.
 */
export function useDebouncedValue<T>(value: T, delayMs = 400): T {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delayMs);
    return () => clearTimeout(timer); // typed again before the delay: cancel and start over
  }, [value, delayMs]);

  return debouncedValue;
}
