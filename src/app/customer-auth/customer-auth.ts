import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { CustomerAuthForm } from './customer-auth-form';
import { HttpErrorResponse } from '@angular/common/http';
import { type CustomerAuthCapabilities, CustomerSession, LEGACY_CUSTOMER_AUTH_CAPABILITIES, PlatformApi } from '../platform-api';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

const messages = {
  codeSent: ['If you receive a verification code, enter it below before it expires.', 'إذا وصلك رمز التحقق، فأدخله أدناه قبل انتهاء صلاحيته.'],
  recoverySent: ['If an eligible account matches, you may receive instructions to set or reset your password. This message does not confirm an account exists.', 'إذا طابقت البيانات حسابًا مؤهلًا، فقد تصلك تعليمات لتعيين كلمة المرور أو إعادة تعيينها. لا تؤكد هذه الرسالة وجود حساب.'],
  mismatch: ['The passwords do not match.', 'كلمتا المرور غير متطابقتين.'],
  reset: ['Your password is ready. Sign in above with your new password.', 'كلمة المرور جاهزة. سجّل الدخول بكلمة المرور الجديدة.'],
  limited: ['Too many attempts. Wait a moment, then try again.', 'أجريت محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.'],
  unavailable: ['We can’t send messages right now. Try again in a few minutes.', 'تعذّر إرسال الرسالة. حاول مرة أخرى بعد قليل.'],
  channelUnavailable: ['Use an available recovery method, or enter a code you already received.', 'استخدم إحدى وسائل الاسترداد المتاحة أو أدخل رمزًا سبق أن تلقيته.'],
  failed: ['Couldn’t complete this step. Check your details and verification code. You can also request a new code or sign in to your account.', 'تعذّر إكمال هذه الخطوة. راجع البيانات ورمز التحقق. يمكنك طلب رمز جديد أو تسجيل الدخول إلى حسابك الحالي.'],
} as const;
type MessageKey = keyof typeof messages | '';

@Component({
  selector: 'cj-customer-auth',
  imports: [CustomerAuthForm],
  templateUrl: './customer-auth.html',
  styleUrl: './customer-auth.scss',
})
export class CustomerAuth {
  readonly lang = input<'en' | 'ar'>('en');
  readonly capabilities = input<CustomerAuthCapabilities | null>(null);
  readonly registered = output<CustomerSession>();
  private readonly api = inject(PlatformApi);
  private readonly destroyRef = inject(DestroyRef);
  readonly mode = signal<'signup' | 'recovery' | null>(null);
  readonly verifying = signal(false);
  readonly busy = signal(false);
  private readonly errorKey = signal<MessageKey>('');
  private readonly noticeKey = signal<MessageKey>('');
  readonly error = computed(() => this.message(this.errorKey()));
  readonly notice = computed(() => this.message(this.noticeKey()));
  readonly seconds = signal(0);
  readonly expired = signal(false);
  readonly rateLimited = signal(false);
  readonly registrationAvailable = computed(() => this.capabilities()?.phone_registration_available ?? false);
  readonly canRequestCode = computed(() => this.mode() === 'signup'
    ? this.registrationAvailable()
    : (this.capabilities()?.recovery_channels.length ?? 0) > 0);
  readonly recoveryChannelHint = computed(() => {
    const channels = this.capabilities()?.recovery_channels ?? [];
    if (channels.length === 0) {
      return this.t('You can still use a code you already received.', 'لا يزال بإمكانك استخدام رمز سبق أن تلقيته.');
    }
    if (channels.length === 1) {
      return channels[0] === 'email'
        ? this.t('New codes are available by email.', 'يمكن طلب رمز جديد عبر البريد الإلكتروني.')
        : this.t('New codes are available by text message.', 'يمكن طلب رمز جديد عبر الرسائل النصية.');
    }
    return '';
  });
  identity = '';
  code = '';
  name = '';
  password = '';
  confirmation = '';
  private challenge = '';
  private resendAt = 0;
  private expiresAt = 0;
  private registrationResendAfter = LEGACY_CUSTOMER_AUTH_CAPABILITIES.recovery_resend_after_seconds;
  private timer?: ReturnType<typeof setTimeout>;
  constructor() {
    this.destroyRef.onDestroy(() => clearTimeout(this.timer));
  }
  t(en: string, ar: string) { return this.lang() === 'ar' ? ar : en; }
  private message(key: MessageKey) { return key ? messages[key][this.lang() === 'ar' ? 1 : 0] : ''; }
  choose(mode: 'signup' | 'recovery' | null) {
    if (this.busy() || (mode === 'signup' && !this.registrationAvailable() && this.mode() !== 'signup')) return;
    this.mode.set(mode);
    this.verifying.set(false);
    this.identity = this.code = this.name = this.password = this.confirmation = this.challenge = '';
    this.errorKey.set(''); this.noticeKey.set('');
    // Keep an existing cooldown when switching forms; the server enforces the limit too.
    this.expiresAt = 0;
    this.tick();
  }
  private tick() {
    clearTimeout(this.timer);
    const now = Date.now();
    this.seconds.set(Math.max(0, Math.ceil((this.resendAt - now) / 1000)));
    if (this.seconds() === 0) this.rateLimited.set(false);
    this.expired.set(this.expiresAt > 0 && now >= this.expiresAt);
    // Once the countdown ends, only the expiry time needs a wake-up.
    const delay = this.seconds() ? 1000 : this.expiresAt - now;
    if (delay > 0) this.timer = setTimeout(() => this.tick(), delay);
  }
  private cooldown(seconds: number) {
    this.resendAt = Date.now() + Math.max(1, seconds) * 1000;
    this.tick();
  }
  sendCode() {
    if (this.busy() || this.seconds() || !this.identity.trim() || !this.mode() || !this.canRequestCode()) return;
    const signup = this.mode() === 'signup';
    const recoveryChannel = this.identity.includes('@') ? 'email' : 'sms';
    if (!signup && !this.capabilities()?.recovery_channels.includes(recoveryChannel)) {
      this.errorKey.set('channelUnavailable');
      return;
    }
    this.busy.set(true); this.errorKey.set(''); this.noticeKey.set('');
    if (signup) {
      this.api.registrationChallenge(this.identity.trim(), this.lang()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (r) => {
          this.challenge = r.data.challenge_id;
          this.expiresAt = Date.now() + r.data.expires_in_seconds * 1000;
          this.registrationResendAfter = r.data.resend_after_seconds;
          this.cooldown(this.registrationResendAfter);
          this.code = ''; this.verifying.set(true); this.busy.set(false);
          this.noticeKey.set('codeSent');
        }, error: (e: HttpErrorResponse) => this.fail(e),
      });
    } else {
      this.api.recoverCustomer(this.identity.trim(), this.lang()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.cooldown(this.recoveryResendAfter()); this.code = ''; this.verifying.set(true); this.busy.set(false);
          this.noticeKey.set('recoverySent');
        }, error: (e: HttpErrorResponse) => this.fail(e),
      });
    }
  }

  useExistingCode(): void {
    if (this.busy() || this.mode() !== 'recovery' || !this.identity.trim()) return;
    this.code = '';
    this.errorKey.set('');
    this.noticeKey.set('');
    this.verifying.set(true);
  }

  private recoveryResendAfter(): number {
    return this.capabilities()?.recovery_resend_after_seconds ?? LEGACY_CUSTOMER_AUTH_CAPABILITIES.recovery_resend_after_seconds;
  }

  complete() {
    if (this.busy() || this.rateLimited() || !this.verifying() || this.expired()) return;
    this.errorKey.set('');
    if (this.password !== this.confirmation) {
      this.errorKey.set('mismatch'); return;
    }
    this.busy.set(true);
    const password = { code: this.code.trim(), password: this.password, password_confirmation: this.confirmation };
    if (this.mode() === 'signup') {
      this.api.registerCustomer({ ...password, challenge_id: this.challenge, name: this.name.trim() }, this.lang()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (r) => {
          this.password = this.confirmation = this.code = ''; this.busy.set(false);
          this.registered.emit(r.data); this.choose(null);
        }, error: (e: HttpErrorResponse) => this.fail(e),
      });
    } else {
      this.api.resetCustomerPassword({ ...password, identity: this.identity.trim() }, this.lang()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.busy.set(false); this.choose(null);
          this.noticeKey.set('reset');
        }, error: (e: HttpErrorResponse) => this.fail(e),
      });
    }
  }
  private fail(e: HttpErrorResponse) {
    this.busy.set(false); this.password = this.confirmation = '';
    if (e.status === 429) {
      const retry = Number(e.headers?.get('Retry-After'));
      const resendAfter = this.mode() === 'signup' ? this.registrationResendAfter : this.recoveryResendAfter();
      this.cooldown(Number.isFinite(retry) && retry > 0 ? retry : resendAfter);
      this.rateLimited.set(true);
      this.errorKey.set('limited');
    } else if (e.status === 503) {
      this.errorKey.set('unavailable');
    } else {
      this.errorKey.set('failed');
    }
  }
}
