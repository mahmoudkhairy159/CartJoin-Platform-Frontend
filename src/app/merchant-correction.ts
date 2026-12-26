import { ChangeDetectionStrategy, Component, DestroyRef, type OnChanges, type SimpleChanges, computed, inject, input, model, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { finalize, type Observable } from 'rxjs';
import { merchantDigits } from './merchant-digits';
import { formatMoney } from './money-format';
import { PlatformApi, type Envelope, type MerchantCorrectionProof, type ProposedMerchantOffer, type RequestedMerchantDocument } from './platform-api';

const errors = {
  challenge: ['Could not send a code. Try again.', 'تعذّر إرسال الرمز. أعد المحاولة.'],
  code: ['Check your verification code or request a new one.', 'تحقق من رمز التحقق أو اطلب رمزًا جديدًا.'],
  review: ['Could not load the requested changes. Try again.', 'تعذّر عرض التغييرات المطلوبة. أعد المحاولة.'],
  documents: ['Review the requested changes again and upload all requested files.', 'راجع التغييرات مجددًا وارفع كل المستندات المطلوبة.'],
  upload: ['Could not upload the document. Check the file and try again.', 'تعذّر رفع المستند. تحقق من الملف وأعد المحاولة.'],
  offer: ['View the requested changes and review the new offer before resubmitting.', 'اعرض التغييرات المطلوبة وراجع العرض الجديد قبل إعادة الإرسال.'],
  submit: ['Check your code and application details.', 'تحقق من الرمز وبيانات الطلب.'],
  wait: ['Please wait before trying again.', 'انتظر قليلًا ثم أعد المحاولة.'],
} as const;

@Component({
  imports: [FormsModule],
  selector: 'app-merchant-correction',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './merchant-correction.html',
})
export class MerchantCorrection implements OnChanges {
  private readonly api = inject(PlatformApi);
  private readonly destroyRef = inject(DestroyRef);
  readonly identity = input.required<{ reference: string; phone: string }>();
  readonly language = input.required<'en' | 'ar'>();
  readonly busy = model(false);
  readonly resubmitted = output<number>();
  readonly formatMoney = formatMoney;
  readonly challenge = signal<string | null>(null);
  readonly error = signal<keyof typeof errors | null>(null);
  readonly message = signal<string | null>(null);
  readonly offer = signal<ProposedMerchantOffer | null>(null);
  readonly documents = signal<RequestedMerchantDocument[]>([]);
  private readonly reviewed = signal(false);
  readonly ready = computed(() => this.reviewed() && this.documents().every(document => !!document.uploaded_at));
  business = '';
  owner = '';
  email = '';
  code = '';
  acceptOffer = false;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['language'] && this.reviewed()) this.clearReview();
  }

  text(en: string, ar: string): string {
    return this.language() === 'ar' ? ar : en;
  }

  errorText(issue: keyof typeof errors): string {
    return errors[issue][this.language() === 'ar' ? 1 : 0];
  }

  requestCode(): void {
    const { reference, phone } = this.identity();
    this.send(this.api.requestCorrectionCode(reference, phone), 'challenge', data => {
      if (data.challenge_id !== this.challenge()) {
        this.code = '';
        this.clearReview();
        this.challenge.set(data.challenge_id);
      }
    });
  }

  clearReview(): void {
    this.reviewed.set(false);
    this.error.set(null);
    this.message.set(null);
    this.offer.set(null);
    this.acceptOffer = false;
    this.documents.set([]);
  }

  loadChanges(): void {
    const proof = this.proof();
    if (!proof || this.busy()) return;
    this.clearReview();
    const locale = this.language();
    this.send(this.api.requestedDocuments(proof, locale), 'review', data => {
      if (this.language() !== locale) return;
      if (!data.verified) {
        this.error.set('code');
        return;
      }
      this.message.set(data.message ?? null);
      this.offer.set(data.offer ?? null);
      this.documents.set(data.documents ?? []);
      this.reviewed.set(true);
    });
  }

  upload(reference: string, field: HTMLInputElement): void {
    const proof = this.proof();
    const file = field.files?.[0];
    if (!proof || !file || this.busy()) return;
    field.value = '';
    this.send(this.api.uploadRequestedDocument(reference, proof, file), 'upload', documents => {
      if (this.reviewed()) this.documents.set(documents);
    });
  }

  submit(): void {
    const proof = this.proof();
    const offer = this.offer();
    if (!proof || !this.ready() || (offer && !this.acceptOffer)) return;
    this.send(this.api.resubmitApplication({
      ...proof,
      business_name: this.business.trim(),
      owner_name: this.owner.trim(),
      email: this.email.trim() || null,
      ...(offer ? { accept_offer_id: offer.id } : {}),
    }), 'submit', data => this.resubmitted.emit(data.status));
  }

  private proof(): MerchantCorrectionProof | null {
    const challenge_id = this.challenge();
    const code = merchantDigits(this.code);
    return challenge_id && /^\d{6}$/.test(code) ? { ...this.identity(), challenge_id, code } : null;
  }

  private send<T>(request: Observable<Envelope<T>>, fallback: keyof typeof errors, success: (data: T) => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (!this.destroyRef.destroyed) this.busy.set(false);
      }),
    ).subscribe({
      next: response => success(response.data),
      error: (failure: HttpErrorResponse) => {
        if (failure.status === 429) this.error.set('wait');
        else if (failure.status === 422 && failure.error?.errors?.documents) {
          this.clearReview();
          this.error.set('documents');
        } else if (failure.status === 422 && failure.error?.errors?.accept_offer_id) {
          this.clearReview();
          this.error.set('offer');
        } else this.error.set(fallback);
      },
    });
  }
}
