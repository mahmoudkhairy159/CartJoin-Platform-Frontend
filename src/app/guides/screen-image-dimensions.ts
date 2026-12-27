import dimensions from './screen-image-dimensions.json';

const recordedSizes: Record<string, number[]> = dimensions;

export function screenImageDimensions(src: string) {
  const [width, height] = recordedSizes[src] ?? [1440, 900];
  return { width, height };
}
