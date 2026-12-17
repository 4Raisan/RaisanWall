/** Shared brand-plate artwork: a 1200×630 field with a 320px tile at (440, 110). */
export const BRAND_PLATE_WIDTH = 1200;
export const BRAND_PLATE_HEIGHT = 630;
export const BRAND_PLATE_RATIO = BRAND_PLATE_WIDTH / BRAND_PLATE_HEIGHT;
/** Corner color of the generated plates (pale lavender, not a photograph). */
export const BRAND_PLATE_CORNER = { r: 243, g: 240, b: 254 } as const;

export type CoverMode = 'plate' | 'scene' | 'mark';
export interface CoverSample {
  width: number;
  height: number;
  /** Corner RGB samples. Null when the pixels could not be read. */
  corners: Array<[number, number, number] | null>;
}

function nearPlateCorner(channel: [number, number, number]): boolean {
  const [r, g, b] = channel;
  return Math.abs(r - BRAND_PLATE_CORNER.r) <= 22
    && Math.abs(g - BRAND_PLATE_CORNER.g) <= 22
    && Math.abs(b - BRAND_PLATE_CORNER.b) <= 22;
}

/**
 * Logo plates fill the square mark. Wide screenshots become a banner.
 * Square artwork stays contained in the mark. Plate-sized images with
 * unreadable pixels keep the logo crop, which matches every generated plate.
 */
export function classifyCover(sample: CoverSample): CoverMode {
  const { width, height } = sample;
  if (width < 8 || height < 8) return 'mark';
  const ratio = width / height;
  const plateSized = width >= 800 && Math.abs(ratio - BRAND_PLATE_RATIO) <= 0.04;
  const readable = sample.corners.filter((corner): corner is [number, number, number] => corner !== null);
  if (plateSized && readable.length >= 4) return readable.every(nearPlateCorner) ? 'plate' : 'scene';
  if (plateSized) return 'plate';
  if (ratio > 1.35) return 'scene';
  return 'mark';
}
