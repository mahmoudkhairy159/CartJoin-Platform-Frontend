import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, finalize } from 'rxjs';
import type { Envelope } from '../platform-api';

interface LinkStatus { available: boolean; linked: boolean; }
interface LinkFlow { state: string; authorization_url: string; }

@Component({
  selector: 'cj-customer-google-link',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (status()?.available || status()?.linked) {
      <section class="account-card">
        <h2>{{ text('Google account', 'حساب Google') }}</h2>
        @if (flow(); as pending) {
          <p>{{ text('Finish verification in Google, then return here to confirm.', 'أكمل التحقق في Google ثم عد إلى هنا للتأكيد.') }}</p>
          <a class="button secondary" [href]="pending.authorization_url" target="_blank" rel="noopener noreferrer">
            {{ text('Continue to Google', 'المتابعة إلى Google') }}
          </a>
          <button class="button" type="button" [disabled]="busy()" (click)="confirm(pending.state)">
            {{ text('Confirm link', 'تأكيد الربط') }}
          </button>
          <button class="button secondary" type="button" [disabled]="busy()" (click)="flow.set(null)">
            {{ text('Cancel', 'إلغاء') }}
          </button>
        } @else {
          <form (submit)="submit(password, $event)">
            <label class="field">{{ text('Current password', 'كلمة المرور الحالية') }}
              <input #password type="password" required maxlength="128" autocomplete="current-password" [disabled]="busy()" />
            </label>
            <button class="button" type="submit" [disabled]="busy()">
              {{ status()?.linked ? text('Unlink Google', 'إلغاء ربط Google') : text('Link Google', 'ربط Google') }}
            </button>
          </form>
        }
        @if (failed()) {
          <p role="alert">{{ text('Couldn’t update the Google link. Try again.', 'تعذّر تحديث ربط Google. حاول مجددًا.') }}</p>
        }
      </section>
    }
  `,
})
export class CustomerGoogleLink {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly endpoint = '/api/platform/v1/customer/social-links/google';
  readonly token = input.required<string>();
  readonly sessionExpired = output<string>();
  readonly lang = input.required<'en' | 'ar'>();
  readonly status = signal<LinkStatus | null>(null);
  readonly flow = signal<LinkFlow | null>(null);
  readonly busy = signal(false);
  readonly failed = signal(false);

  constructor() {
    effect((onCleanup) => {
      this.flow.set(null);
      this.status.set(null);
      this.failed.set(false);
      const token = this.token();
      if (!token) return;
      const request = this.http.get<Envelope<LinkStatus>>(this.endpoint, this.options(token))
        .subscribe({
          next: (response) => { if (token === this.token()) this.status.set(response.data); },
          error: (error) => {
            if (error?.status === 401 && token === this.token()) this.sessionExpired.emit(token);
          },
        });
      onCleanup(() => request.unsubscribe());
    });
  }

  text(english: string, arabic: string): string {
    return this.lang() === 'ar' ? arabic : english;
  }

  submit(inputElement: HTMLInputElement, event: Event): void {
    event.preventDefault();
    const currentPassword = inputElement.value;
    inputElement.value = '';
    if (!currentPassword || this.busy()) return;
    const body = { current_password: currentPassword };
    if (this.status()?.linked) {
      this.run(this.http.delete(this.endpoint, { ...this.options(), body }), () => this.setLinked(false));
    } else {
      this.run(this.http.post<Envelope<LinkFlow>>(this.endpoint + '/start', body, this.options()),
        (response) => this.flow.set(response.data));
    }
  }

  confirm(state: string): void {
    if (this.busy()) return;
    this.run(this.http.post(this.endpoint + '/confirm', { state }, this.options()), () => this.setLinked(true));
  }

  private setLinked(linked: boolean): void {
    this.status.update((status) => ({ linked, available: status?.available ?? false }));
    this.flow.set(null);
  }

  private options(token = this.token()) {
    return { headers: { Authorization: 'Bearer ' + token } };
  }

  private run<T>(request: Observable<T>, success: (result: T) => void): void {
    const token = this.token();
    this.busy.set(true);
    this.failed.set(false);
    request.pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => { if (token === this.token()) success(result); },
      error: (error) => {
        if (token !== this.token()) return;
        if (error?.status === 401) this.sessionExpired.emit(token);
        else this.failed.set(true);
      },
    });
  }
}
