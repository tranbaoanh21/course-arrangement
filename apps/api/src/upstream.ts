/** Bound each upstream fetch, including response body consumption. No write retries. */
export function timeoutFetch(timeoutMs: number, fetcher: typeof fetch = fetch): typeof fetch {
  return async (input, init) => {
    const original = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    const deadline = AbortSignal.timeout(timeoutMs);
    return fetcher(input, { ...init, signal: original ? AbortSignal.any([original, deadline]) : deadline });
  };
}
