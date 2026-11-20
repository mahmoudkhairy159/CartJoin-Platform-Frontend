import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ReferenceCache } from '@cartjoin/dashboard-core/reference-cache';

type Copy = Record<'en' | 'ar', string>;
type Focus = [number, number, number, number];

export interface Step {
  image: string;
  imageAr?: string;
  focus: Focus;
  focusAr?: Focus;
  title: Copy;
  body: Copy;
}

export interface TourData {
  steps: Step[];
  sizes: Record<string, { width: number; height: number }>;
}

@Injectable({ providedIn: 'root' })
export class TourDocuments {
  private readonly http = inject(HttpClient);
  private readonly referenceCache = inject(ReferenceCache);

  read(id: string) {
    return this.referenceCache.read({ domain: 'guided-tours', scope: 'platform', locale: 'all', params: { id } },
      () => this.http.get<TourData>('/guided-screens/' + encodeURIComponent(id) + '.json'));
  }
}
