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
export function toast(message: string) {
  const element = document.querySelector<HTMLElement>('#toast');
  if (!element) return;
  element.textContent = message; element.classList.add('visible');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => element.classList.remove('visible'), 3200);
}
document.querySelectorAll<HTMLElement>('[data-copy]').forEach(button => button.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(button.dataset.copy || ''); toast('Copied to your clipboard.'); }
  catch { toast('Could not copy. Select the code and copy it manually.'); }
}));
const wall = () => document.querySelector<HTMLElement>('[data-wall]');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const viewKey = 'raisanwall-post-view';

function savedView() {
  try { return localStorage.getItem(viewKey) === 'list' ? 'list' : 'grid'; } catch { return 'grid'; }
}

function applyView(view: string) {
  document.querySelector('#post-grid')?.classList.toggle('list-view', view === 'list');
  document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(button => {
    const active = button.dataset.view === view;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function glide(root: HTMLElement, previous: Map<string, DOMRect>, activeBefore?: DOMRect) {
  if (motion.matches) return;
  root.querySelectorAll<HTMLElement>('[data-note-id]').forEach(note => {
    const before = previous.get(note.dataset.noteId || '');
    const after = note.getBoundingClientRect();
    const transform = before
      ? `translate(${before.left - after.left}px, ${before.top - after.top}px)`
      : 'translateY(9px)';
    note.animate([{ transform, opacity: before ? 1 : 0 }, { transform: 'none', opacity: 1 }],
      { duration: 240, easing: 'cubic-bezier(.2,.75,.25,1)' });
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
type WallFocus = 'category' | 'sort' | 'feed';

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
    current.replaceWith(next);
    applyView(savedView());
    if (!push) window.scrollTo({ top: history.state?.wallY ?? 0, behavior: 'instant' });
    else if (focus === 'feed') window.scrollTo({ top: 0, behavior: 'instant' });
    glide(next, previous, activeBefore);
    const focusTarget = focus === 'category' ? '[aria-current=page]' : focus === 'sort' ? '#sort' : '#feed-title';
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
      applyView(value);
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
    if (!link.matches('[data-wall-category], [data-wall-page], [data-wall-link]')) return;
    event.preventDefault();
    if (link.href !== location.href) void loadWall(new URL(link.href), true, link.hasAttribute('data-wall-category') ? 'category' : 'feed');
  });

  document.addEventListener('change', event => {
    if (event.target instanceof HTMLSelectElement && event.target.id === 'sort') event.target.form?.requestSubmit();
  });
  document.addEventListener('submit', event => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.matches('[data-wall-sort], #search-dialog form')) return;
    event.preventDefault();
    const url = new URL('/', location.origin);
    const isSort = form.hasAttribute('data-wall-sort');
    if (!isSort) url.search = location.search;
    for (const [name, value] of new FormData(form)) {
      if (typeof value === 'string' && value.trim()) url.searchParams.set(name, value.trim());
      else url.searchParams.delete(name);
    }
    url.searchParams.delete('page');
    if (!isSort) document.querySelector<HTMLDialogElement>('#search-dialog')?.close();
    if (url.href !== location.href) void loadWall(url, true, isSort ? 'sort' : 'feed');
  });
  window.addEventListener('popstate', () => { if (location.pathname === '/') void loadWall(new URL(location.href), false); });
  window.addEventListener('pageshow', () => {
    document.querySelectorAll<HTMLElement>('[data-note-link]').forEach(link => { link.style.viewTransitionName = ''; });
  });
}

document.querySelector('[data-share]')?.addEventListener('click', async () => {
  try {
    if (navigator.share) await navigator.share({ title: document.title, url: location.href });
    else { await navigator.clipboard.writeText(location.href); toast('Post link copied.'); }
  } catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) toast('Copy the address from your browser to share this post.'); }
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
