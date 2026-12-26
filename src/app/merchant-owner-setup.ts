import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { PlatformApi } from './platform-api';
import { merchantDigits } from './merchant-digits';

@Component({
  selector: 'app-merchant-owner-setup',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './merchant-owner-setup.html',
})
export class MerchantOwnerSetup {
  private readonly api = inject(PlatformApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly challengeId = signal('');
  private readonly workspace = signal<{ code: string; dashboardUrl?: string | null } | null>(null);
  private expiresAt = 0;
  readonly applicationReference = input.required<string>();
  readonly phone = input.required<string>();
  readonly language = input.required<'en' | 'ar'>();
  readonly busy = signal(false);
  readonly codeRequested = this.challengeId.asReadonly();
  readonly delivery = signal<'queued' | 'sent' | 'failed' | null>(null);
  readonly completed = computed(() => {
    const workspace = this.workspace();
    return workspace && {
      code: workspace.code,
      url: dashboardSignIn(workspace.dashboardUrl, workspace.code, this.language()),
    };
  });
  readonly error = signal('');
  code = '';
  password = '';
  confirmation = '';

  requestCode(): void {
    if (this.busy()) return;
    this.error.set('');
    this.busy.set(true);
    this.api.requestOwnerSetupCode(this.applicationReference(), this.phone())
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: ({ data }) => {
          if (data.challenge_id !== this.challengeId()) this.code = '';
          this.challengeId.set(data.challenge_id);
          this.expiresAt = Date.parse(data.expires_at);
          this.delivery.set(data.delivery_state);
          this.busy.set(false);
        },
        error: (failure: HttpErrorResponse) => this.handleError(failure, false),
      });
  }

  submit(): void {
    const challengeId = this.challengeId();
    if (this.busy() || !challengeId) return;
    if (Date.now() >= this.expiresAt) {
      this.error.set(this.text('This code expired. Request another code.', 'انتهت صلاحية الرمز. اطلب رمزًا جديدًا.'));
      return;
    }
    if (this.password !== this.confirmation || !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,72}$/.test(this.password)) {
      this.error.set(this.text('Use matching passwords with 8–72 characters, including uppercase and lowercase letters, a number, and a symbol.', 'أدخل كلمة مرور مطابقة من ٨ إلى ٧٢ خانة تتضمن حروفًا كبيرة وصغيرة ورقمًا ورمزًا.'));
      return;
    }
    this.error.set('');
    this.busy.set(true);
    this.api.completeOwnerSetup({
      reference: this.applicationReference(),
      phone: this.phone(),
      challenge_id: challengeId,
      code: merchantDigits(this.code),
      password: this.password,
      password_confirmation: this.confirmation,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ data }) => {
        this.workspace.set({ code: data.tenant_code, dashboardUrl: data.dashboard_url });
        this.code = '';
        this.password = '';
        this.confirmation = '';
        this.busy.set(false);
      },
      error: (failure: HttpErrorResponse) => this.handleError(failure, true),
    });
  }

  text(en: string, ar: string): string {
    return this.language() === 'ar' ? ar : en;
  }

  private handleError(failure: HttpErrorResponse, verifying: boolean): void {
    this.busy.set(false);
    if (failure.status === 429) {
      this.error.set(this.text('Wait before trying again.', 'انتظر قليلًا ثم أعد المحاولة.'));
    } else if (verifying && failure.status === 422) {
      this.error.set(this.text('The code could not be verified. Check it or request another code.', 'تعذّر التحقق من الرمز. راجعه أو اطلب رمزًا جديدًا.'));
    } else {
      this.error.set(this.text('Owner setup is temporarily unavailable. Try again.', 'إعداد حساب المالك غير متاح مؤقتًا. أعد المحاولة.'));
    }
  }
}

function dashboardSignIn(configured: string | null | undefined, workspace: string, language: 'en' | 'ar'): string | null {
  if (!configured) return null;
  try {
    const destination = new URL(configured);
    if (destination.protocol !== 'https:' || destination.username || destination.password) return null;
    if (destination.pathname === '/') destination.pathname = '/auth/login';
    destination.hash = '';
    destination.searchParams.set('workspace', workspace);
    destination.searchParams.set('lang', language);
    return destination.href;
  } catch {
    return null;
  }
}
