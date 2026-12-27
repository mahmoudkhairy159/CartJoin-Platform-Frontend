import { Component, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  imports: [FormsModule],
  selector: 'cj-status-lookup',
  templateUrl: './status-lookup.html',
  styles: ':host { display: block; }',
})
export class StatusLookup {
  readonly lang = input.required<'en' | 'ar'>();
  readonly busy = input.required<boolean>();
  readonly reference = model.required<string>();
  readonly verificationPhone = model.required<string>();
  readonly edited = output<void>();
  readonly requested = output<void>();

  protected text(en: string, ar: string): string {
    return this.lang() === 'ar' ? ar : en;
  }
}
