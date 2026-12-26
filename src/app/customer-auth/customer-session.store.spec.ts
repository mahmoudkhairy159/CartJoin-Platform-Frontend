import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';

import { CustomerSession, PlatformApi } from '../platform-api';
import { CustomerSessionStore } from './customer-session.store';

describe('Platform customer sessions', () => {
  const key = 'cartjoin.platform.customer';
  const verified = { name: 'Example', token: 'first', expires_in_minutes: 20 };
  const api = {
    session: vi.fn(), login: vi.fn(), logout: vi.fn(),
    customerSessions: vi.fn(), revokeCustomerSession: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    sessionStorage.removeItem(key);
    TestBed.configureTestingModule({ providers: [CustomerSessionStore, { provide: PlatformApi, useValue: api }] });
  });

  afterEach(() => {
    vi.useRealTimers();
    sessionStorage.removeItem(key);
  });

  it('bounds a stalled check, blocks duplicate attempts and permits signing in again', () => {
    vi.useFakeTimers();
    sessionStorage.setItem(key, 'saved');
    api.session.mockReturnValue(new Subject());
    const account = TestBed.inject(CustomerSessionStore);
    account.restore();
    account.restore();
    account.showSessions();
    expect(api.session).toHaveBeenCalledOnce();
    expect(api.customerSessions).not.toHaveBeenCalled();
    expect(account.token()).toBe('');
    vi.advanceTimersByTime(10_000);
    expect(account.busy()).toBe(false);
    expect(account.error()).toBe('restore');
    expect(sessionStorage.getItem(key)).toBe('saved');
    account.signInAgain();
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(account.error()).toBeNull();
  });

  it('never releases an unverified token to private panels on a malformed response', () => {
    sessionStorage.setItem(key, 'saved');
    api.session.mockReturnValue(of({ data: {} }));
    const account = TestBed.inject(CustomerSessionStore);
    account.restore();
    expect(account.token()).toBe('');
    expect(account.error()).toBe('restore');
  });

  it('keeps a late login from replacing an already verified registration', () => {
    const login = new Subject<{ data: CustomerSession }>();
    api.login.mockReturnValue(login);
    const account = TestBed.inject(CustomerSessionStore);
    account.identity = '  buyer ';
    account.password = 'sample';
    account.signIn();
    account.signIn();
    expect(api.login).toHaveBeenCalledOnce();
    expect(api.login).toHaveBeenCalledWith('buyer', 'sample');
    expect(account.password).toBe('');
    account.accept(verified);
    login.next({ data: { ...verified, token: 'late' } });
    expect(account.token()).toBe('first');
    expect(sessionStorage.getItem(key)).toBe('first');
    expect(account.busy()).toBe(false);
  });

  it('clears stale rows when revocation succeeds but the list cannot reload', () => {
    api.customerSessions.mockReturnValueOnce(of({ items: [{ id: 9 }], pagination: { current_page: 2, last_page: 2 } }))
      .mockReturnValueOnce(throwError(() => ({ status: 500 })));
    api.revokeCustomerSession.mockReturnValue(of({ data: { current: false } }));
    const account = TestBed.inject(CustomerSessionStore);
    account.accept(verified);
    account.showSessions(2);
    expect(account.sessions()?.items[0]?.id).toBe(9);
    account.revoke(9);
    expect(api.revokeCustomerSession).toHaveBeenCalledWith('first', 9);
    expect(api.customerSessions).toHaveBeenLastCalledWith('first', 1);
    expect(account.sessions()).toBeNull();
    expect(account.token()).toBe('first');
    expect(account.error()).toBe('sessions');
  });

  it('discards a previous session list if a different customer is accepted', () => {
    const result = new Subject();
    api.customerSessions.mockReturnValue(result);
    const account = TestBed.inject(CustomerSessionStore);
    account.accept(verified);
    account.showSessions();
    account.accept({ ...verified, token: 'second' });
    result.error({ status: 401 });
    expect(account.token()).toBe('second');
    expect(account.sessions()).toBeNull();
    expect(account.busy()).toBe(false);
  });

  it('clears all tab state when the current session is revoked', () => {
    api.revokeCustomerSession.mockReturnValue(of({ data: { current: true } }));
    const account = TestBed.inject(CustomerSessionStore);
    account.accept(verified);
    account.revoke(10);
    expect(api.customerSessions).not.toHaveBeenCalled();
    expect(account.hasCredential()).toBe(false);
    expect(account.name()).toBe('');
    expect(sessionStorage.getItem(key)).toBeNull();
  });

  it('ignores a late private response from another token and cancels active requests on expiry', () => {
    const pending = new Subject();
    api.customerSessions.mockReturnValue(pending);
    const account = TestBed.inject(CustomerSessionStore);
    account.accept(verified);
    account.showSessions();
    account.expire('other');
    expect(account.busy()).toBe(true);
    expect(account.token()).toBe('first');
    account.expire('first');
    pending.next({ items: [{ id: 7 }] });
    expect(account.busy()).toBe(false);
    expect(account.sessions()).toBeNull();
    expect(account.hasCredential()).toBe(false);
  });
});
