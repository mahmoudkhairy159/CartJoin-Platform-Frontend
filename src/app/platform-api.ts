import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
export interface Plan { id:number; slug:string; version:number; name:string; description:string|null; translations:Record<string,{name:string;description?:string}>; billing_cycle:1|2; currency_code:string; price:string; trial_days:number; grace_days:number; max_products:number|null; max_vendors:number|null; max_staff:number|null; marketplace_enabled:boolean; is_test:boolean; }
export interface ApplicationPayload { business_name:string;owner_name:string;phone:string;email?:string;requested_mode:number;plan_id?:number;idempotency_key:string; }
export interface Envelope<T> {data:T;success:boolean;statusCode:number;message?:string;}
@Injectable({providedIn:'root'})
export class PlatformApi {
  private readonly http=inject(HttpClient);
  plans(){return this.http.get<Envelope<Plan[]>>('/api/platform/v1/plans');}
  apply(payload:ApplicationPayload){return this.http.post<Envelope<{reference:string;status:number}>>('/api/platform/v1/merchant-applications',payload);}
}
