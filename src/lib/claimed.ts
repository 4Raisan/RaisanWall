export const CLAIMED_TITLE_MAX = 40;
export const CLAIMED_LIMIT = 50;
export const CLAIMED_SEED_ID = 'a1c1a1ed-0000-4000-8000-00000000c1a1';
export const CLAIMED_SEED_LOGO = '/claimed/popvpn.png';
export const CLAIMED_SEED_KEY = 'claimed_seed_popvpn';

const mediaLogo = /^\/media\/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(?:png|jpg|webp|gif|avif))$/;
const bundledLogo = /^\/claimed\/[a-zA-Z0-9][a-zA-Z0-9._-]*\.(?:png|jpg|webp|gif|avif)$/;

/** R2 object key for an uploaded claimed logo, or null for bundled and remote logos. */
export function claimedMediaKey(logo: string): string | null {
  return mediaLogo.exec(logo)?.[1] ?? null;
}

export function isBundledClaimedLogo(logo: string): boolean {
  return bundledLogo.test(logo) && !logo.split('/').some(part => part === '.' || part === '..');
}

/** Calendar date shown on the wall, for example 13 June 2027. */
export function claimedDateLabel(endsOn: string): string {
  const [year, month, day] = endsOn.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, day)));
}
