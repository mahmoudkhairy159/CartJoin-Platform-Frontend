import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize, take, timer } from 'rxjs';
import { PlatformApi } from '../platform-api';

type Issue = 'email' | 'phone' | 'name' | 'password' | 'confirmation' | 'code' | 'limit' | 'retry';

@Component({
  selector: 'cj-seller-application',
  imports: [ReactiveFormsModule],
  templateUrl: './seller-application.html',
  styleUrl: './seller-application.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SellerApplication {
  private readonly api = inject(PlatformApi);
  private readonly builder = inject(FormBuilder).nonNullable;
  private readonly destroyRef = inject(DestroyRef);

  readonly lang = input.required<'en' | 'ar'>();
  readonly step = signal<'application' | 'verification' | 'submitted'>('application');
  readonly busy = signal(false);
  readonly seconds = signal(0);
  readonly issue = signal<Issue | null>(null);
  readonly application = this.builder.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    phone: ['', Validators.pattern(/^\+[1-9][0-9]{9,14}$/)],
    owner_name: [''],
    name_en: [''],
    name_ar: [''],
  });
  readonly verification = this.builder.group({ code: '', password: '', password_confirmation: '' });

  t(en: string, ar: string): string {
    return this.lang() === 'ar' ? ar : en;
  }

  edit(): void {
    if (this.busy()) return;
    this.verification.reset();
    this.issue.set(null);
    this.step.set('application');
  }

  send(): void {
    if (this.busy() || this.seconds() || this.step() === 'submitted') return;
    const fields = this.application.getRawValue();
    for (const key of Object.keys(fields) as (keyof typeof fields)[]) fields[key] = fields[key].trim();
    this.application.setValue(fields);
    if (this.application.controls.email.invalid) return this.issue.set('email');
    if (!fields.phone || this.application.controls.phone.invalid) return this.issue.set('phone');
    if ([fields.name_en, fields.name_ar, fields.owner_name].some((name, index) =>
      [...name].length < 2 || [...name].length > (index === 2 ? 120 : 160)
    )) return this.issue.set('name');

    this.busy.set(true);
    this.issue.set(null);
    this.api.applyAsSeller(fields)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false)))
      .subscribe({
        next: () => {
          this.verification.reset();
          this.step.set('verification');
          this.seconds.set(60);
          timer(1000, 1000).pipe(take(60), takeUntilDestroyed(this.destroyRef))
            .subscribe(tick => this.seconds.set(59 - tick));
        },
        error: (error: unknown) => this.failure(error),
      });
  }

  verify(): void {
    if (this.busy() || this.step() !== 'verification') return;
    const { code, password, password_confirmation } = this.verification.getRawValue();
    if (code.trim().length !== 48) return this.issue.set('code');
    const length = [...password].length;
    if (length < 12 || length > 72 || !/\p{Ll}/u.test(password) || !/\p{Lu}/u.test(password) ||
        !/\p{N}/u.test(password) || !/[\p{Z}\p{S}\p{P}]/u.test(password)) return this.issue.set('password');
    if (password !== password_confirmation) return this.issue.set('confirmation');

    this.busy.set(true);
    this.issue.set(null);
    this.api.verifySeller({
      email: this.application.controls.email.value, code: code.trim(), password, password_confirmation,
    }).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false)))
      .subscribe({
        next: () => {
          this.verification.reset();
          this.application.reset();
          this.step.set('submitted');
        },
        error: (error: unknown) => this.failure(error),
      });
  }

  private failure(error: unknown): void {
    if (error && typeof error === 'object' && 'status' in error) {
      if (error.status === 429) return this.issue.set('limit');
      if (error.status === 422 && 'error' in error) {
        const body = error.error;
        if (body && typeof body === 'object' && 'errors' in body) {
          const fields = body.errors;
          if (fields && typeof fields === 'object') {
            for (const key of ['email', 'phone', 'password', 'code'] as const) {
              if (key in fields) return this.issue.set(key);
            }
            if ('owner_name' in fields || 'name_en' in fields || 'name_ar' in fields) return this.issue.set('name');
          }
        }
      }
    }
    this.issue.set('retry');
  }
}
