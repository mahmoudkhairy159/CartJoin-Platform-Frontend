import { Component, computed, signal, inject, HostListener } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PlatformApi, Plan } from './platform-api';

@Component({selector:'app-root', imports:[FormsModule], templateUrl:'./app.html'})
export class App {
  readonly language = signal<'en'|'ar'>('en');
  readonly arabic = computed(() => this.language() === 'ar');
  readonly view = signal<'home'|'plans'|'join'|'discover'>('home');
  private readonly api=inject(PlatformApi);
  readonly plans=signal<Plan[]>([]);
  readonly plansLoading=signal(false);
  readonly planError=signal(false);
  readonly receipt=signal('');
  readonly submitted = signal(false);
  selectedPlan:number|null=null;
  private applicationKey=crypto.randomUUID();
  private lastApplicationPayload='';
  readonly error = signal('');
  readonly busy = signal(false);
  businessName = ''; ownerName = ''; phone = ''; email = ''; mode = 1;
  constructor(){this.syncRoute();}
  @HostListener('window:popstate') syncRoute():void{
    const segments=location.pathname.split('/').filter(Boolean);const locale=segments[0];
    if(locale==='en'||locale==='ar')this.language.set(segments.shift() as 'en'|'ar');
    this.applyLanguage();const path=segments[0]??'home';
    this.view.set(['plans','join','discover'].includes(path)?path as 'plans'|'join'|'discover':'home');
    if(this.view()==='plans'||this.view()==='join')this.loadPlans();
  }
  private applyLanguage():void{document.documentElement.lang=this.language();document.documentElement.dir=this.arabic()?'rtl':'ltr';document.title=this.text('CartJoin — your store, your next chapter','CartJoin — متجرك وخطوتك القادمة');}
  private path(view:string):string{return '/'+this.language()+(view==='home'?'':'/'+view);}
  loadPlans():void{this.plansLoading.set(true);this.planError.set(false);this.api.plans().subscribe({next:r=>{this.plans.set(r.data);this.plansLoading.set(false);},error:()=>{this.planError.set(true);this.plansLoading.set(false);}});}
  planName(plan:Plan):string{return plan.translations[this.language()]?.name??plan.name;}
  choosePlan(plan:Plan):void{this.selectedPlan=plan.id;this.mode=plan.marketplace_enabled?2:1;this.navigate('join');}
  submit():void{
    if(this.busy()||this.submitted())return;
    this.busy.set(true);this.error.set('');
    const payload={business_name:this.businessName.trim(),owner_name:this.ownerName.trim(),phone:this.phone.trim(),...(this.email.trim()?{email:this.email.trim()}:{}),requested_mode:this.mode,...(this.selectedPlan?{plan_id:this.selectedPlan}:{})};
    const serialized=JSON.stringify(payload);if(this.lastApplicationPayload&&this.lastApplicationPayload!==serialized)this.applicationKey=crypto.randomUUID();this.lastApplicationPayload=serialized;
    this.api.apply({...payload,idempotency_key:this.applicationKey}).subscribe({
      next:r=>{this.receipt.set(r.data.reference);this.submitted.set(true);this.busy.set(false);},
      error:()=>{this.error.set(this.text('We could not submit your application. Check your details and retry. Your retry uses the same request reference to prevent duplicates.','تعذر إرسال طلبك. راجع البيانات وأعد المحاولة. نستخدم مرجع الطلب نفسه لمنع تكرار التسجيل.'));this.busy.set(false);}});
  }
  text(en:string, ar:string):string { return this.arabic() ? ar : en; }
  switchLanguage():void { this.language.update(v=>v==='en'?'ar':'en');this.applyLanguage();history.replaceState({},'',this.path(this.view())); }
  navigate(view:'home'|'plans'|'join'|'discover'):void { this.view.set(view); history.pushState({},'',this.path(view));if(view==='plans'||view==='join')this.loadPlans(); window.scrollTo({top:0,behavior:'smooth'}); }
}
