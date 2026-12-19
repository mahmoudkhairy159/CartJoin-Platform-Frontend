// Persist only the retry key for this tab. Application details stay in memory.
const APPLICATION_RETRY_KEY = 'cartjoin.platform.application-attempt';

export function readPendingApplicationKey(): string | null {
  try {
    const key = sessionStorage.getItem(APPLICATION_RETRY_KEY);
    return key && /^[a-f\d-]{36}$/i.test(key) ? key : null;
  } catch {
    return null;
  }
}

export function rememberPendingApplicationKey(key: string | null): void {
  try {
    if (key) sessionStorage.setItem(APPLICATION_RETRY_KEY, key);
    else sessionStorage.removeItem(APPLICATION_RETRY_KEY);
  } catch {
    /* The current page can still retry with its in-memory key. */
  }
}
