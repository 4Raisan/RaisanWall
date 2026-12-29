import { classifyCover, type CoverSample } from '../lib/covers';

const dialog = document.querySelector<HTMLDialogElement>('#search-dialog');
document.querySelectorAll('[data-open-search]').forEach(button => button.addEventListener('click', () => dialog?.showModal()));
document.querySelector('[data-close-search]')?.addEventListener('click', () => dialog?.close());
dialog?.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
document.addEventListener('keydown', event => {
  if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((event.target as HTMLElement).tagName) && !(event.target as HTMLElement).isContentEditable) {
    event.preventDefault(); dialog?.showModal();
  }
});
let toastTimer: ReturnType<typeof setTimeout>;
export function toast(message: string, duration = 1600) {
  const element = document.querySelector<HTMLElement>('#toast');
  if (!element) return;
  element.textContent = message; element.classList.add('visible');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => element.classList.remove('visible'), duration);
}
document.querySelectorAll<HTMLElement>('[data-copy]').forEach(button => button.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(button.dataset.copy || ''); toast('Copied!'); }
  catch { toast('Could not copy. Select the code and copy it manually.', 3200); }
}));

function sampleCover(img: HTMLImageElement): CoverSample {
  const width = img.naturalWidth;
  const height = img.naturalHeight;
  const corners: CoverSample['corners'] = [null, null, null, null];
  if (width < 8 || height < 8) return { width, height, corners };
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return { width, height, corners };
    ([[1, 1], [width - 2, 1], [1, height - 2], [width - 2, height - 2]] as Array<[number, number]>).forEach(([x, y], index) => {
      context.clearRect(0, 0, 1, 1);
      context.drawImage(img, x, y, 1, 1, 0, 0, 1, 1);
      const pixel = context.getImageData(0, 0, 1, 1).data;
      corners[index] = [pixel[0], pixel[1], pixel[2]];
    });
  } catch { return { width, height, corners: [null, null, null, null] }; }
  return { width, height, corners };
}

function paintCover(img: HTMLImageElement) {
  if (!img.naturalWidth) return;
  const mode = classifyCover(sampleCover(img));
  const mark = img.closest<HTMLElement>('.note-banner-mark');
  if (!mark) return;
  mark.classList.toggle('logo-plate', mode === 'plate' && mark.classList.contains('small-mark'));
  mark.classList.toggle('fit-contain', mode === 'mark');
  const note = img.closest<HTMLElement>('.wall-note');
  note?.classList.toggle('is-scene', mode === 'scene');
  note?.classList.toggle('is-plate', mode === 'plate');
  note?.classList.toggle('is-mark', mode === 'mark');
}

function refreshCovers(root: Pick<Document, 'querySelectorAll'> = document) {
  root.querySelectorAll<HTMLImageElement>('img[data-cover-fit]').forEach(img => {
    if (img.complete && img.naturalWidth) paintCover(img);
  });
}

const coverHost = window as Window & { __rwCovers?: HTMLImageElement[] };
const covers = coverHost.__rwCovers ?? (coverHost.__rwCovers = []);
covers.splice(0).forEach(paintCover);
covers.push = function paintQueuedCover(...items: HTMLImageElement[]) {
  items.forEach(paintCover);
  return items.length;
};
refreshCovers();
const wall = () => document.querySelector<HTMLElement>('[data-wall]');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const viewKey = 'raisanwall-post-view';

function savedView() {
  try { return localStorage.getItem(viewKey) === 'list' ? 'list' : 'grid'; } catch { return 'grid'; }
}

// Size each track span from the card itself, including late cover and font changes.
// Sparse auto-placement preserves reading order as the shortest column fills.
const sizes = new ResizeObserver(entries => {
  for (const entry of entries) {
    const card = entry.target as HTMLElement;
    card.style.setProperty('--rows', String(Math.ceil((entry.borderBoxSize[0].blockSize + 16) / 4)));
  }
});
function packGrid(grid: HTMLElement | null) {
  sizes.disconnect();
  if (!grid || grid.classList.contains('list-view')) return;
  const cards = Array.from(grid.querySelectorAll<HTMLElement>('.wall-note'));
  const heights = cards.map(card => card.offsetHeight);
  cards.forEach((card, index) => {
    card.style.setProperty('--rows', String(Math.ceil((heights[index] + 16) / 4)));
    sizes.observe(card, { box: 'border-box' });
  });
  grid.classList.add('packed');
}

function applyView(view: string, animate = false) {
  const root = wall();
  const previous = animate && root && !motion.matches
    ? new Map(Array.from(root.querySelectorAll<HTMLElement>('[data-note-id]'), note => [note.dataset.noteId || '', note.getBoundingClientRect()]))
    : null;
  const grid = document.querySelector<HTMLElement>('#post-grid');
  grid?.classList.toggle('list-view', view === 'list');
  packGrid(grid);
  document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(button => {
    const active = button.dataset.view === view;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  if (previous && root) glide(root, previous);
}

function glide(root: HTMLElement, previous: Map<string, DOMRect>, activeBefore?: DOMRect) {
  if (motion.matches) return;
  root.querySelectorAll<HTMLElement>('[data-note-id]').forEach(note => {
    const before = previous.get(note.dataset.noteId || '');
    const after = note.getBoundingClientRect();
    const transform = before
      ? `translate(${before.left - after.left}px, ${before.top - after.top}px)`
      : 'translateY(6px)';
    note.animate([{ transform, opacity: before ? 1 : 0 }, { transform: 'none', opacity: 1 }],
      { duration: 180, easing: 'cubic-bezier(.2,.75,.25,1)' });
  });
  const nav = root.querySelector<HTMLElement>('.category-nav');
  const active = nav?.querySelector('[aria-current=page]');
  if (!nav || !active || !activeBefore) return;
  const end = active.getBoundingClientRect();
  const bounds = nav.getBoundingClientRect();
  const indicator = document.createElement('span');
  indicator.className = 'category-indicator';
  Object.assign(indicator.style, {
    left: `${end.left - bounds.left}px`, top: `${end.top - bounds.top}px`,
    width: `${end.width}px`, height: `${end.height}px`,
  });
  nav.insertBefore(indicator, nav.firstChild);
  nav.classList.add('is-gliding');
  const animation = indicator.animate([
    { transform: `translate(${activeBefore.left - end.left}px, ${activeBefore.top - end.top}px) scaleX(${activeBefore.width / end.width})` },
    { transform: 'none' },
  ], { duration: 240, easing: 'cubic-bezier(.2,.75,.25,1)' });
  animation.onfinish = () => { indicator.remove(); nav.classList.remove('is-gliding'); };
}

let pending: AbortController | undefined;
type WallFocus = 'topic' | 'category' | 'sort' | 'feed' | 'claimed';

async function loadWall(url: URL, push: boolean, focus: WallFocus = 'feed') {
  const current = wall();
  if (!current) return;
  pending?.abort();
  const request = new AbortController();
  pending = request;
  current.setAttribute('aria-busy', 'true');
  try {
    const response = await fetch(url, { signal: request.signal });
    if (!response.ok) throw new Error('Wall unavailable');
    const documentCopy = new DOMParser().parseFromString(await response.text(), 'text/html');
    if (request.signal.aborted) return;
    const next = documentCopy.querySelector<HTMLElement>('[data-wall]');
    if (!next) throw new Error('Wall markup missing');
    const previous = new Map(Array.from(current.querySelectorAll<HTMLElement>('[data-note-id]'), note =>
      [note.dataset.noteId || '', note.getBoundingClientRect()]));
    const activeBefore = current.querySelector('.category-nav [aria-current=page]')?.getBoundingClientRect();
    if (push) {
      history.replaceState({ ...history.state, wallY: scrollY }, '');
      history.pushState({ wall: true }, '', url);
    }
    // Keep the head consistent with server-rendered pages on back/forward and in-place navigation.
    document.title = documentCopy.title;
    const metadata = 'link[rel="canonical"], meta[name="robots"], meta[name="description"], meta[property^="og:"], meta[name^="twitter:"], script[type="application/ld+json"]';
    document.head.querySelectorAll(metadata).forEach(node => node.remove());
    documentCopy.head.querySelectorAll(metadata).forEach(node => document.head.appendChild(node));
    current.replaceWith(next);
    applyView(savedView());
    refreshCovers(next);
    if (!push) window.scrollTo({ top: history.state?.wallY ?? 0, behavior: 'instant' });
    else if (focus === 'feed') window.scrollTo({ top: 0, behavior: 'instant' });
    glide(next, previous, activeBefore);
    const focusTarget = focus === 'topic' ? '#topic' : focus === 'category' ? '[aria-current=page]' : focus === 'sort' ? '#sort' : focus === 'claimed' ? '#claimed-title' : '#feed-title';
    if (push) next.querySelector<HTMLElement>(focusTarget)?.focus({ preventScroll: true });
  } catch {
    if (!request.signal.aborted) {
      if (push) location.assign(url);
      else location.reload();
    }
  } finally {
    if (pending === request) {
      pending = undefined;
      current.removeAttribute('aria-busy');
    }
  }
}

if (wall()) {
  applyView(savedView());
  document.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const view = event.target.closest<HTMLButtonElement>('[data-view]');
    if (view) {
      const value = view.dataset.view === 'list' ? 'list' : 'grid';
      applyView(value, true);
      try { localStorage.setItem(viewKey, value); } catch {}
      return;
    }
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
    const link = event.target.closest<HTMLAnchorElement>('a');
    if (!link) return;
    if (link.matches('[data-note-link], .ending-note')) {
      history.replaceState({ ...history.state, wallY: scrollY }, '');
      if (!motion.matches && link.matches('[data-note-link]')) link.style.viewTransitionName = 'wall-post-title';
      return;
    }
    if (!link.matches('[data-wall-category], [data-wall-page], [data-wall-link], [data-wall-claimed]')) return;
    event.preventDefault();
    if (link.href !== location.href) void loadWall(new URL(link.href), true, link.hasAttribute('data-wall-claimed') ? 'claimed' : link.hasAttribute('data-wall-category') ? 'category' : 'feed');
  });

  document.addEventListener('change', event => {
    if (event.target instanceof HTMLSelectElement && ['sort', 'topic'].includes(event.target.id)) event.target.form?.requestSubmit();
  });
  document.addEventListener('submit', event => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.matches('[data-wall-sort], [data-wall-topic], #search-dialog form')) return;
    event.preventDefault();
    const url = new URL('/', location.origin);
    const isSort = form.hasAttribute('data-wall-sort');
    const isTopic = form.hasAttribute('data-wall-topic');
    if (!isSort && !isTopic) url.search = location.search;
    for (const [name, value] of new FormData(form)) {
      if (typeof value === 'string' && value.trim()) url.searchParams.set(name, value.trim());
      else url.searchParams.delete(name);
    }
    url.searchParams.delete('page');
    if (!isSort && !isTopic) document.querySelector<HTMLDialogElement>('#search-dialog')?.close();
    if (url.href !== location.href) void loadWall(url, true, isTopic ? 'topic' : isSort ? 'sort' : 'feed');
  });
  window.addEventListener('popstate', () => { if (location.pathname === '/') void loadWall(new URL(location.href), false); });
  window.addEventListener('pageshow', () => {
    document.querySelectorAll<HTMLElement>('[data-note-link]').forEach(link => { link.style.viewTransitionName = ''; });
  });
}

document.querySelector('[data-share]')?.addEventListener('click', async () => {
  try {
    if (navigator.share) await navigator.share({ title: document.title, url: location.href });
    else { await navigator.clipboard.writeText(location.href); toast('Copied!'); }
  } catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) toast('Copy the address from your browser to share this post.', 3200); }
});
const backToWall = document.querySelector<HTMLAnchorElement>('a.back-link[href="/"]');
if (backToWall && location.pathname.startsWith('/post/') && document.referrer) {
  const previous = new URL(document.referrer);
  if (previous.origin === location.origin && previous.pathname === '/') {
    backToWall.href = previous.href;
    backToWall.addEventListener('click', event => {
      if (!event.button && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && history.length > 1) {
        event.preventDefault();
        history.back();
      }
    });
  }
}
if (location.pathname === '/' || location.pathname.startsWith('/post/')) {
  fetch('/api/visit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: location.pathname }), keepalive: true }).catch(() => {});
}

// Keep the native pointer for precision and add a small theme-colored echo.
if (document.documentElement.hasAttribute('data-theme')) {
  const pointer = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const echo = document.createElement('span');
  echo.className = 'pointer-echo';
  echo.setAttribute('aria-hidden', 'true');
  const hide = () => echo.remove();
  pointer.addEventListener('change', hide);
  window.addEventListener('blur', hide);
  document.documentElement.addEventListener('pointerleave', hide);
  document.addEventListener('pointermove', event => {
    if (!pointer.matches || event.pointerType !== 'mouse' || !(event.target instanceof Element)
      || event.target.closest('input, textarea, select, dialog, [contenteditable]')) return hide();
    echo.style.translate = `${event.clientX}px ${event.clientY}px`;
    echo.classList.toggle('interactive', !!event.target.closest('a, button'));
    if (!echo.isConnected) document.body.appendChild(echo);
  }, { passive: true });
}
