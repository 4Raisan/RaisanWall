import type { OfferEndType } from './types';

export const categories = ['AI & tech', 'Apps', 'Games', 'Offers', 'Thoughts'] as const;
export const categoryIcons: Record<string, string> = { 'AI & tech': 'spark', Apps: 'app', Games: 'game', Offers: 'tag', Thoughts: 'thought' };

/** Stored excerpts sometimes open with a deadline placeholder before the real note. */
const DEADLINE_FILLER = /^(?:\s*No (?:claim )?(?:deadline|expiry|expiration)(?: (?:date|has been|was))* (?:announced|listed|specified|published|provided|stated)\s*[.!:;\u2013\u2014-]*\s*)+/i;

export function cardExcerpt(value: string): string {
  return value.replace(DEADLINE_FILLER, '').replace(/\s+/g, ' ').trim();
}

/** Hide categories with no public posts. Keep the active filter visible. */
export function publicCategories(counts: { category: string; count: number }[], active = ''): string[] {
  const live = new Set(counts.filter(row => Number(row.count) > 0).map(row => row.category));
  return categories.filter(item => live.has(item) || item === active);
}

/** Page to send visitors to when the request is past the last page. Null stays put. */
export function wallPageTarget(page: number, pages: number): number | null {
  const last = Math.max(pages, 1);
  return page > last ? last : null;
}
export const categoryClass = (category: string) => category === 'AI & tech' ? 'ai' : category.toLowerCase();
export function dateLabel(value: string | null, long = false) {
  if (!value) return 'Not yet';
  return new Intl.DateTimeFormat('en', { month: long ? 'long' : 'short', day: 'numeric', ...(long ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(new Date(value));
}
export function relativeDate(value: string | null) {
  if (!value) return '';
  const days = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 86400000));
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return dateLabel(value);
}
export function offerState(start: string | null, end: string | null) {
  if (start && new Date(start).getTime() > Date.now()) return 'Upcoming';
  if (end && new Date(end).getTime() <= Date.now()) return 'Expired';
  return 'Active';
}
/** Missing or unknown values keep the original claim-by meaning. */
export function offerEndType(value: string | null | undefined): OfferEndType {
  return value === 'free_until' ? 'free_until' : 'claim_by';
}
/** Date badge for an offer end, such as Claim by Jan 2 or Free until Jan 2. */
export function offerEndDateLabel(end: string, type?: string | null, long = false) {
  const date = dateLabel(end, long);
  return offerEndType(type) === 'free_until' ? `Free until ${date}` : `Claim by ${date}`;
}
/** Countdown used on the Ending soon strip. */
export function offerEndCountdown(deadline: string | null, type?: string | null, now = Date.now()) {
  if (!deadline) return 'Ending soon';
  const days = Math.ceil((Date.parse(deadline) - now) / 86_400_000);
  if (offerEndType(type) === 'free_until') {
    return days <= 1 ? 'Free use ends within a day' : `Free use ends in ${days} days`;
  }
  return days <= 1 ? 'Claim within a day' : `Claim in ${days} days`;
}
export const compactNumber = (n: number) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
