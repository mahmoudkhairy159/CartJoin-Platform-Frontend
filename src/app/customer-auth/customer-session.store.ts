import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription, finalize, of, switchMap, timeout } from 'rxjs';

import { CustomerSession, CustomerSessionPage, PlatformApi } from '../platform-api';

const storageKey = 'cartjoin.platform.customer';
type SessionError = 'restore' | 'login' | 'password' | 'rate-limit' | 'logout' | 'sessions';

function savedToken(): string {
  try {
    return sessionStorage.getItem(storageKey) ?? '';
  } catch {
    return '';
  }
}

/** The tab may remember a credential, but only a verified session can open private panels. */
@Injectable()
export class CustomerSessionStore {
  private readonly api = inject(PlatformApi);
  private readonly destroy = inject(DestroyRef);
  private readonly session = signal({ token: savedToken(), name: '' });
  private request?: Subscription;

  identity = '';
  password = '';
  readonly busy = signal(false);
  readonly error = signal<SessionError | null>(null);
  readonly sessions = signal<CustomerSessionPage | null>(null);
  readonly hasCredential = computed(() => !!this.session().token);
  readonly name = computed(() => this.session().name);
  readonly token = computed(() => this.name() ? this.session().token : '');
  readonly restoring = computed(() => this.hasCredential() && !this.name() && this.busy());

  restore(): void {
    const { token, name } = this.session();
    if (!token || name || this.busy()) return;
    this.run(this.api.session(token), (response) => {
      const customer = response?.data?.name;
      if (typeof customer !== 'string' || !customer.trim()) {
        this.error.set('restore');
        return;
      }
      this.session.set({ token, name: customer });
    }, (status) => {
      if (status === 401 || status === 403) this.clear();
      else this.error.set('restore');
    });
  }

  signIn(): void {
    if (this.busy() || this.hasCredential()) return;
    const login = this.api.login(this.identity.trim(), this.password);
    this.password = '';
    this.run(login, (response) => this.accept(response?.data), (status) => {
      this.error.set(status === 428 ? 'password' : status === 429 ? 'rate-limit' : 'login');
    });
  }

  accept(session: CustomerSession): void {
    if (typeof session?.name !== 'string' || !session.name.trim() ||
        typeof session.token !== 'string' || !session.token.trim()) {
      this.error.set('login');
      return;
    }
    // Registration can finish while an earlier login is still pending.
    this.request?.unsubscribe();
    this.replace(session.token, session.name);
  }

  signOut(everywhere = false): void {
    const token = this.token();
    if (!token || this.busy()) return;
    this.run(this.api.logout(token, everywhere), () => this.clear(), (status) => {
      if (status === 401) this.clear();
      else this.error.set('logout');
    });
  }

  showSessions(page = 1): void {
    const token = this.token();
    if (!token || this.busy()) return;
    this.run(this.api.customerSessions(token, page),
      (result) => this.sessions.set(result), (status) => this.sessionFailure(status));
  }

  revoke(id: number): void {
    const token = this.token();
    if (!token || this.busy()) return;
    const update = this.api.revokeCustomerSession(token, id).pipe(
      switchMap((result) => {
        // A failed list refresh must not leave the revoked entry actionable.
        this.sessions.set(null);
        return result.data.current ? of(null) : this.api.customerSessions(token, 1);
      }),
    );
    this.run(update, (page) => page ? this.sessions.set(page) : this.clear(),
      (status) => this.sessionFailure(status));
  }

  leaveAccount(): void {
    this.request?.unsubscribe();
    this.resetForm();
    this.sessions.set(null);
    this.error.set(null);
    // Keep the credential for the next check, never a previous authorization decision.
    this.session.update(({ token }) => ({ token, name: '' }));
  }

  expire(token: string): void {
    if (!token || token !== this.token()) return;
    this.request?.unsubscribe();
    this.clear();
  }

  private resetForm(): void {
    this.identity = '';
    this.password = '';
  }

  signInAgain(): void {
    if (this.error() === 'restore') this.clear();
  }

  private sessionFailure(status: number): void {
    if (status === 401) this.clear();
    else {
      this.sessions.set(null);
      this.error.set('sessions');
    }
  }

  private clear(): void {
    this.replace('', '');
  }

  private replace(token: string, name: string): void {
    this.resetForm();
    this.sessions.set(null);
    this.error.set(null);
    this.session.set({ token, name });
    try {
      if (token) sessionStorage.setItem(storageKey, token);
      else sessionStorage.removeItem(storageKey);
    } catch {
      // The active session still works in memory when tab storage is disabled.
    }
  }

  private run<T>(request: Observable<T>, success: (value: T) => void, failure: (status: number) => void): void {
    this.busy.set(true);
    this.error.set(null);
    this.request = request.pipe(
      timeout({ first: 10_000 }),
      takeUntilDestroyed(this.destroy),
      finalize(() => this.busy.set(false)),
    ).subscribe({ next: success, error: (error: { status?: number } | null) => failure(error?.status ?? 0) });
  }
}
