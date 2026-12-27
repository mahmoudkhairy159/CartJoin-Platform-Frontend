import { Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SkeletonComponent } from '@cartjoin/dashboard-core/skeleton';
import type { App } from './app';
import { PlatformPagination } from './pagination';

@Component({
  imports: [FormsModule, SkeletonComponent, PlatformPagination],
  selector: 'cj-merchant-application',
  templateUrl: './merchant-application.html',
})
export class MerchantApplication {
  // The shell owns the draft across navigation and the handoff to status.
  readonly application = input.required<App>();
}
