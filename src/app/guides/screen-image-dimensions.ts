import dimensions from './screen-image-dimensions.json';
import type { ImageSource } from '@cartjoin/dashboard-core/image';

const recordedSizes: Record<string, number[]> = dimensions;

export function screenImageDimensions(src: string) {
  const [width, height] = recordedSizes[src] ?? [1440, 900];
  return { width, height };
}

export function screenImageSources(src: string, width: number): ImageSource[] {
  if (!src.endsWith('.webp')) return [];
  const derivatives = [480, 960].filter((candidate) => candidate < width)
    .map((candidate) => ({ width: candidate, url: src.slice(0, -5) + '-' + candidate + 'w.webp' }));
  return [...derivatives, { width, url: src }];
}
