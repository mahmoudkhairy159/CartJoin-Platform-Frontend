import { Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { CustomerAuth } from './customer-auth';

@Component({
  imports: [FormsModule],
  selector: 'cj-customer-auth-form',
  styleUrl: './customer-auth-form.scss',
  templateUrl: './customer-auth-form.html',
})
export class CustomerAuthForm {
  readonly controller = input.required<CustomerAuth>();
}
