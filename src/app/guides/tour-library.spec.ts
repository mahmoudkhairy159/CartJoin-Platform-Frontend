import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { TourDocuments, type TourData } from './tour-documents';
import inventory from './tour-inventory.json';
import { TourLibrary } from './tour-library';

const example: TourData = {
  steps: [{
    image: 'tenant-dashboard.webp',
    focus: [58, 2, 20, 8],
    title: { en: 'Confirm your store', ar: 'تأكد من اسم متجرك' },
    body: { en: 'Check the store name', ar: 'راجع اسم المتجر' },
  }],
  sizes: { 'tenant-dashboard.webp': { width: 1265, height: 712 } },
};

describe('Tour library loading', () => {
  function open(hash: string, lang: 'en' | 'ar' = 'en') {
    const read = vi.fn(() => of(example));
    TestBed.configureTestingModule({ providers: [{ provide: TourDocuments, useValue: { read } }] });
    const fixture = TestBed.createComponent(TourLibrary);
    fixture.componentRef.setInput('hash', hash);
    fixture.componentRef.setInput('lang', lang);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    return { fixture, host, read, library: fixture.componentInstance };
  }

  it('keeps the role badges accurate without opening the feature directory', async () => {
    const { fixture, host, read, library } = open('guides/user');
    await fixture.whenStable();
    expect(library.inventory.status()).toBe('idle');
    expect(read).not.toHaveBeenCalled();
    expect(host.querySelector('.play-cover img')?.getAttribute('src')).toContain('user-shop-native-en');
    for (const role of library.roles) {
      expect(role.featureCount).toBe(inventory.filter((item) => item.role === role.id).length);
    }
  });

  it('loads the video and the correct caption track only after a request, resetting on language change', async () => {
    const { fixture, host } = open('guides/tenant', 'ar');
    await fixture.whenStable();
    expect(host.querySelector('video, track')).toBeNull();
    const poster = host.querySelector('.play-cover img')!;
    expect(poster.getAttribute('srcset')).toContain('tenant-dashboard-480w.webp');
    expect(poster.getAttribute('srcset')).toContain('tenant-dashboard-960w.webp');
    host.querySelector<HTMLButtonElement>('.play-cover')!.click();
    await fixture.whenStable();
    const video = host.querySelector('video')!;
    expect(video.controls).toBe(true);
    expect(video.autoplay).toBe(true);
    expect(video.getAttribute('src')).toBe('/tour-media/ar/g-tenant.mp4');
    expect(video.querySelector('track[default]')?.getAttribute('src')).toBe('/tour-media/ar/g-tenant.vtt');
    fixture.componentRef.setInput('lang', 'en');
    await fixture.whenStable();
    expect(host.querySelector('video')).toBeNull();
    expect(host.querySelector('.play-cover')).not.toBeNull();
  });

  it('opens a localized feature directly without fetching the role cover or a related guide', async () => {
    const { fixture, host, read } = open('guides/tenant/screen/tenant-products', 'ar');
    await fixture.whenStable();
    expect(host.querySelector('h1')?.textContent).toBe(inventory.find((item) => item.id === 'tenant-products')!.ar);
    expect(host.querySelector('.feature-image')?.getAttribute('href')).toContain('tenant-products-ar.webp');
    expect(host.querySelector('video, track')).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it('keeps the selected cover video when opening the feature directory for the same role', async () => {
    const { fixture, host, read } = open('guides/tenant');
    host.querySelector<HTMLButtonElement>('.play-cover')!.click();
    await fixture.whenStable();
    const player = host.querySelector('video');
    expect(player).not.toBeNull();
    fixture.componentRef.setInput('hash', 'guides/tenant/features');
    fixture.detectChanges();
    expect(host.querySelector('video')).toBe(player);
    await fixture.whenStable();
    expect(host.querySelector('video')).toBe(player);
    expect(read).toHaveBeenCalledExactlyOnceWith('tenant');
  });

  it('preserves bilingual search and group filtering after the lazy directory is ready', async () => {
    const { fixture, library, host } = open('guides/tenant/features');
    await fixture.whenStable();
    expect(host.querySelectorAll('.group-links a')).toHaveLength(library.role().featureCount);
    library.search.set(' المْنتجات  SHOWCASE-heat ');
    await fixture.whenStable();
    expect(host.querySelector('a[href$="/screen/tenant-products"]')).not.toBeNull();
    library.group.set('Overview');
    await fixture.whenStable();
    expect(host.querySelector('.no-match')).not.toBeNull();
    host.querySelector<HTMLButtonElement>('.no-match button')!.click();
    await fixture.whenStable();
    expect(host.querySelectorAll('.group-links a')).toHaveLength(library.role().featureCount);
  });

  it('builds the enlarged stage only while open and keeps walkthroughs independent of the directory', async () => {
    const { fixture, library, host, read } = open('guides/tenant/walk/tenant');
    await fixture.whenStable();
    expect(library.inventory.status()).toBe('idle');
    expect(read).toHaveBeenCalledExactlyOnceWith('tenant');
    expect(host.querySelectorAll('.stage')).toHaveLength(1);
    const dialog = host.querySelector('dialog')!;
    dialog.showModal = () => { dialog.open = true; };
    host.querySelector<HTMLButtonElement>('.image-actions button')!.click();
    await fixture.whenStable();
    expect(dialog.querySelector('.stage img')).not.toBeNull();
    dialog.dispatchEvent(new Event('close'));
    await fixture.whenStable();
    expect(dialog.querySelector('.stage')).toBeNull();
  });
});
