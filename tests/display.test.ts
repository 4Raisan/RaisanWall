import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { classifyCover } from '../src/lib/covers';
import { cardExcerpt, categoryClass, compactNumber, dateLabel, offerEndCountdown, offerEndDateLabel, offerEndType, offerState, publicCategories, relativeDate, wallPageTarget } from '../src/lib/display';

afterEach(() => vi.useRealTimers());
describe('wall display helpers', () => {
  it('formats dates consistently in UTC', () => {
    expect(dateLabel('2026-10-28T23:30:00Z')).toBe('Oct 28');
    expect(dateLabel('2026-10-28T23:30:00Z', true)).toBe('October 28, 2026');
    expect(dateLabel(null)).toBe('Not yet');
  });
  it('handles dates relative to the present', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-28T12:00:00Z'));
    expect(relativeDate('2026-10-28T01:00:00Z')).toBe('Today');
    expect(relativeDate('2026-10-27T12:00:00Z')).toBe('Yesterday');
    expect(relativeDate('2026-10-25T12:00:00Z')).toBe('3 days ago');
    expect(relativeDate(null)).toBe('');
  });
  it('switches offer states at the exact start and end times', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-28T12:00:00Z'));
    expect(offerState('2026-10-28T12:00:01Z', null)).toBe('Upcoming');
    expect(offerState('2026-10-28T12:00:00Z', '2026-10-29T12:00:00Z')).toBe('Active');
    expect(offerState(null, '2026-10-28T12:00:00Z')).toBe('Expired');
    expect(offerState(null, null)).toBe('Active');
  });
  it('labels claim-by and free-until end dates without changing the countdown style', () => {
    expect(offerEndType(undefined)).toBe('claim_by');
    expect(offerEndType('claim_by')).toBe('claim_by');
    expect(offerEndType('free_until')).toBe('free_until');
    expect(offerEndDateLabel('2026-01-02T00:00:00Z')).toBe('Claim by Jan 2');
    expect(offerEndDateLabel('2026-01-02T00:00:00Z', 'claim_by')).toBe('Claim by Jan 2');
    expect(offerEndDateLabel('2026-01-02T00:00:00Z', 'free_until')).toBe('Free until Jan 2');
    expect(offerEndDateLabel('2026-01-02T00:00:00Z', 'free_until', true)).toBe('Free until January 2, 2026');
    const now = Date.parse('2026-01-01T00:00:00Z');
    expect(offerEndCountdown(null)).toBe('Ending soon');
    expect(offerEndCountdown('2026-01-01T12:00:00Z', 'claim_by', now)).toBe('Claim within a day');
    expect(offerEndCountdown('2026-01-03T00:00:00Z', 'claim_by', now)).toBe('Claim in 2 days');
    expect(offerEndCountdown('2026-01-01T12:00:00Z', 'free_until', now)).toBe('Free use ends within a day');
    expect(offerEndCountdown('2026-01-03T00:00:00Z', 'free_until', now)).toBe('Free use ends in 2 days');
  });
  it('maps category names to class-safe values', () => {
    expect(categoryClass('AI & tech')).toBe('ai');
    expect(categoryClass('Apps')).toBe('apps');
  });
  it('formats genuine counts without padding or invented values', () => {
    expect(compactNumber(0)).toBe('0');
    expect(compactNumber(8)).toBe('8');
    expect(compactNumber(1500)).toBe('1.5K');
  });
  it('drops deadline filler and keeps the note that follows', () => {
    expect(cardExcerpt('No claim deadline announced. Startups can apply for free credits.')).toBe('Startups can apply for free credits.');
    expect(cardExcerpt('No deadline announced.')).toBe('');
    expect(cardExcerpt('No expiry date has been published. Hello there.')).toBe('Hello there.');
    expect(cardExcerpt('No claim deadline announced. No expiration was specified. The useful part.')).toBe('The useful part.');
    expect(cardExcerpt('Claim by Dec 21. The offer stays free until then.')).toBe('Claim by Dec 21. The offer stays free until then.');
  });
  it('hides empty categories and keeps the one being viewed', () => {
    const counts = [{ category: 'AI & tech', count: 4 }, { category: 'Offers', count: 2 }, { category: 'Thoughts', count: 1 }, { category: 'Apps', count: 0 }];
    expect(publicCategories(counts)).toEqual(['AI & tech', 'Offers', 'Thoughts']);
    expect(publicCategories(counts, 'Apps')).toEqual(['AI & tech', 'Apps', 'Offers', 'Thoughts']);
  });
  it('sends out-of-range pages back to the last real page', () => {
    expect(wallPageTarget(1, 3)).toBeNull();
    expect(wallPageTarget(3, 3)).toBeNull();
    expect(wallPageTarget(4, 3)).toBe(3);
    expect(wallPageTarget(4, 1)).toBe(1);
    expect(wallPageTarget(4, 0)).toBe(1);
    expect(wallPageTarget(1, 0)).toBeNull();
  });
});

describe('cover treatment', () => {
  const pale: [number, number, number] = [243, 240, 254];
  it('crops generated brand plates and banners real screenshots', () => {
    expect(classifyCover({ width: 1200, height: 630, corners: [pale, pale, pale, pale] })).toBe('plate');
    expect(classifyCover({ width: 1200, height: 630, corners: [null, null, null, null] })).toBe('plate');
    expect(classifyCover({ width: 1200, height: 630, corners: [[20, 20, 20], [20, 20, 20], [20, 20, 20], [20, 20, 20]] })).toBe('scene');
    expect(classifyCover({ width: 1027, height: 600, corners: [[20, 20, 20], [20, 20, 20], [20, 20, 20], [20, 20, 20]] })).toBe('scene');
    expect(classifyCover({ width: 512, height: 512, corners: [pale, pale, pale, pale] })).toBe('mark');
  });
});

describe('public wall defaults', () => {
  it('opens on Ocean, shares a fallback image, and does not offer Studio from an empty wall', () => {
    const layout = readFileSync(new URL('../src/layouts/Layout.astro', import.meta.url), 'utf8');
    const theme = readFileSync(new URL('../public/wall-theme.js', import.meta.url), 'utf8');
    const index = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
    const wall = readFileSync(new URL('../src/styles/wall.css', import.meta.url), 'utf8');
    const themes = readFileSync(new URL('../src/styles/themes.css', import.meta.url), 'utf8');
    expect(layout).toContain("defaultTheme = 'ocean'");
    expect(layout).toContain("'/og.png'");
    expect(layout).toContain('property="og:image"');
    expect(layout).toContain('data-theme={defaultTheme}');
    expect(layout).toContain('<script is:inline src="/wall-theme.js"></script>');
    expect(layout).toContain('class="theme-swatches"');
    expect(layout).not.toContain("studio ? undefined : defaultTheme");
    expect(layout).not.toContain('{!studio && <script is:inline src="/wall-theme.js"></script>}');
    expect(theme).toContain("root.dataset.theme || 'ocean'");
    expect(theme).toContain("const key = 'raisanwall-theme'");
    expect(index).not.toContain('Open Studio');
    expect(wall).not.toContain('text-transform: uppercase');
    expect(wall).not.toContain('legacy-mark');
    expect(themes).not.toContain('#f8e4e1');
    expect(themes).toContain('[data-theme="ember"]');
  });
  it('keeps every card banner visual and the title in the body', () => {
    const note = readFileSync(new URL('../src/components/WallNote.astro', import.meta.url), 'utf8');
    const wall = readFileSync(new URL('../src/styles/wall.css', import.meta.url), 'utf8');
    const post = readFileSync(new URL('../src/pages/post/[slug].astro', import.meta.url), 'utf8');
    const studio = readFileSync(new URL('../src/pages/studio.astro', import.meta.url), 'utf8');
    const studioCss = readFileSync(new URL('../src/styles/studio.css', import.meta.url), 'utf8');
    const editor = readFileSync(new URL('../src/scripts/studio.ts', import.meta.url), 'utf8');
    const banner = note.slice(note.indexOf('class="note-banner"'), note.indexOf('</div>', note.indexOf('class="note-banner"')));
    expect(banner).toContain('PostMark');
    expect(banner).not.toContain('note-link');
    expect(banner).not.toContain('<h3');
    expect(note.indexOf('note-link')).toBeGreaterThan(note.indexOf('note-banner'));
    expect(note).toContain('Take it off the wall');
    expect(note).toContain('offerEndDateLabel');
    expect(note).not.toContain('note-brand-name');
    expect(post).toContain('offerEndDateLabel');
    expect(studio).toContain('name="offer_end_type"');
    expect(studio).toContain('offer_end_type');
    expect(studio).toContain('claim_by');
    expect(studio).toContain('free_until');
    expect(editor).toContain('offer_end_type');
    expect(wall).toContain('aspect-ratio: 2.4');
    expect(wall).toContain('-webkit-line-clamp: 3');
    expect(wall).toContain('align-items: start');
    expect(wall).not.toContain('margin-top: auto');
    expect(wall).toContain('.wall-note.is-plate');
    expect(wall).toContain('.wall-note.is-scene');
    expect(wall).toContain('repeat(4, minmax(0, 1fr))');
    expect(post).toContain('<WallNote');
    expect(post).not.toContain('PostCard');
    expect(studio).toContain('name="pinned"');
    expect(studio).toContain('PUT / PATCH');
    expect(studio).toContain('defaultTheme={settings.default_theme}');
    expect(studioCss).toContain('background: var(--surface)');
    expect(studioCss).toContain('.editor-dialog');
    expect(studioCss).not.toContain('background: white');
    expect(editor).toContain('data.pinned');
  });
});
