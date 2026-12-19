import { readPendingApplicationKey, rememberPendingApplicationKey } from './application-retry';

describe('merchant application retries', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('restores the retry key until the application is completed', () => {
    const key = crypto.randomUUID();
    rememberPendingApplicationKey(key);
    expect(readPendingApplicationKey()).toBe(key);
    rememberPendingApplicationKey(null);
    expect(readPendingApplicationKey()).toBeNull();
  });

  it('ignores malformed keys from a previous visit', () => {
    rememberPendingApplicationKey('invalid');
    expect(readPendingApplicationKey()).toBeNull();
  });

  it('allows in-memory retries when tab storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(readPendingApplicationKey()).toBeNull();
    expect(() => rememberPendingApplicationKey(crypto.randomUUID())).not.toThrow();
  });
});
