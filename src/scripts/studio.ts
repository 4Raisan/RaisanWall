import { dateLabel } from '../lib/display';
import { toast } from './public';
import type { ClaimedEntry, Post } from '../lib/types';

async function request<T = Record<string, unknown>>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, { ...options, headers: { ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...options.headers } });
  const data = await response.json() as Record<string, unknown>;
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'The request failed. Please try again.');
  return data as T;
}
function message(id: string, text = '') { const target = document.getElementById(id); if (target) target.textContent = text; }
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.';

document.querySelector<HTMLFormElement>('#login-form')?.addEventListener('submit', async event => {
  event.preventDefault(); const form = event.currentTarget as HTMLFormElement;
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  button.disabled = true; message('login-error');
  try { await request('/api/auth/login', { method: 'POST', body: JSON.stringify({ password: new FormData(form).get('password') }) }); location.replace('/studio'); }
  catch (error) { message('login-error', errorText(error)); button.disabled = false; }
});
document.querySelector('#logout-button')?.addEventListener('click', async () => {
  try { await request('/api/auth/logout', { method: 'POST' }); location.replace('/studio'); }
  catch (error) { toast(errorText(error)); }
});
document.querySelector<HTMLFormElement>('#settings-form')?.addEventListener('submit', async event => {
  event.preventDefault(); const form = event.currentTarget as HTMLFormElement;
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  button.disabled = true; message('settings-error');
  const data = Object.fromEntries(new FormData(form));
  data.launch_date = new Date(`${data.launch_date}T00:00:00.000Z`).toISOString();
  try { await request('/api/settings', { method: 'PUT', body: JSON.stringify(data) }); toast('Wall settings saved.'); }
  catch (error) { message('settings-error', errorText(error)); }
  finally { button.disabled = false; }
});

const editor = document.querySelector<HTMLDialogElement>('#editor-dialog');
const form = document.querySelector<HTMLFormElement>('#post-form');
let dirty = false;
let busy = false;
let currentPost: Post | null = null;
let previewSequence = 0;
const field = (name: string) => form?.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const localDate = (value: string | null) => {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
function updatePublishing() {
  if (!form) return;
  const status = field('status').value;
  document.getElementById('schedule-label')!.hidden = status !== 'scheduled';
  field('published_at').required = status === 'scheduled';
  const save = document.getElementById('save-post');
  if (save) save.textContent = status === 'archived' ? 'Save archive' : status === 'draft' ? 'Save draft' : status === 'scheduled' ? 'Schedule post' : currentPost?.status === 'published' ? 'Save changes' : 'Publish post';
}
function showCover(url: string) {
  const image = document.querySelector<HTMLImageElement>('#cover-preview');
  if (!image) return;
  let allowed = false;
  try { const parsed = new URL(url, location.origin); allowed = !!url && (parsed.protocol === 'https:' || parsed.origin === location.origin && /^\/(media|art)\//.test(parsed.pathname)); } catch { /* Invalid URLs stay in the form for correction. */ }
  image.hidden = !allowed;
  if (allowed) image.src = url; else image.removeAttribute('src');
}
const topicButtons = document.querySelectorAll<HTMLButtonElement>('[data-topic-tag]');
function readTags() {
  return field('tags').value.split(',').map(tag => tag.trim().replace(/^#/, '')).filter(Boolean);
}
function syncTopics() {
  const tags = readTags().map(tag => tag.toLowerCase());
  topicButtons.forEach(button => button.setAttribute('aria-pressed', String(tags.includes(button.dataset.topicTag!))));
}
field('tags')?.addEventListener('input', syncTopics);
topicButtons.forEach(button => button.addEventListener('click', () => {
  const key = button.dataset.topicTag!;
  const tags = readTags().filter(tag => tag.toLowerCase() !== key);
  if (button.getAttribute('aria-pressed') !== 'true') tags.push(key);
  field('tags').value = tags.join(', ');
  dirty = true;
  syncTopics();
}));

function openEditor(post: Post | null = null) {
  if (!form || !editor) return;
  form.reset(); currentPost = post; dirty = false; busy = false;
  message('post-error'); message('upload-status');
  document.getElementById('content-preview')!.hidden = true;
  document.getElementById('post-body')!.hidden = false;
  document.getElementById('preview-button')!.textContent = 'Preview';
  document.getElementById('editor-title')!.textContent = post ? 'Edit post' : 'New post';
  document.getElementById('delete-post')!.hidden = !post;
  field('id').value = post?.id || ''; field('updated_at').value = post?.updated_at || '';
  if (post) {
    for (const key of ['title', 'slug', 'excerpt', 'body', 'format', 'category', 'cover_image', 'link_url', 'link_label', 'invite_code', 'status'] as const) field(key).value = post[key] || '';
    field('tags').value = post.tags.join(', ');
    for (const key of ['offer_start', 'offer_end', 'published_at'] as const) field(key).value = localDate(post[key]);
    field('offer_end_type').value = post.offer_end_type === 'free_until' ? 'free_until' : 'claim_by';
    (field('pinned') as HTMLInputElement).checked = post.pinned;
  }
  syncTopics(); updatePublishing(); showCover(post?.cover_image || ''); editor.showModal();
}
function closeEditor() {
  if (busy) { toast('Wait for the current action to finish.'); return; }
  if (dirty) document.querySelector<HTMLDialogElement>('#discard-dialog')?.showModal();
  else editor?.close();
}
document.getElementById('new-post')?.addEventListener('click', () => openEditor());
document.querySelectorAll<HTMLButtonElement>('[data-archive], [data-remove]').forEach(button => button.addEventListener('click', async () => {
  const actions = button.closest<HTMLElement>('.post-actions')!;
  const title = actions.parentElement!.querySelector('strong')!.textContent;
  const remove = button.hasAttribute('data-remove');
  if (remove && !confirm(`Permanently delete “${title}”? This cannot be undone.`)) return;
  const path = `/api/posts/${actions.dataset.post}`;
  button.disabled = true;
  try {
    await request(path, remove
      ? { method: 'DELETE', headers: { 'If-Match': `"${actions.dataset.version}"` } }
      : { method: 'PATCH', body: JSON.stringify({ status: 'archived', expected_updated_at: actions.dataset.version }) });
    try { sessionStorage.setItem('studio-notice', remove ? 'Post deleted.' : 'Post archived. Find it in Archived.'); } catch {}
    location.reload();
  } catch (error) { toast(errorText(error), 4000); button.disabled = false; }
}));

document.querySelectorAll<HTMLButtonElement>('[data-feature]').forEach(button => button.addEventListener('click', async () => {
  const actions = button.closest<HTMLElement>('.post-actions')!;
  const path = `/api/posts/${actions.dataset.post}`;
  const feature = button.dataset.feature;
  const enabled = button.getAttribute('aria-pressed') !== 'true';
  button.disabled = true;
  try {
    if (feature === 'pinned') {
      const { post } = await request<{ post: Post }>(path, {
        method: 'PATCH', body: JSON.stringify({ pinned: enabled, expected_updated_at: actions.dataset.version }),
      });
      actions.dataset.version = post.updated_at;
      const time = actions.parentElement!.querySelector('time')!;
      time.dateTime = post.updated_at;
      time.textContent = dateLabel(post.updated_at);
    } else {
      await request(`${path}/feature`, { method: 'PUT', body: JSON.stringify({ feature, enabled }) });
    }
    button.setAttribute('aria-pressed', String(enabled));
    toast(feature === 'pinned' ? (enabled ? 'Post pinned' : 'Post unpinned')
      : enabled ? `Marked for ${button.title}` : feature === 'ending' ? 'Back to automatic deadlines' : 'Removed from Hot offers');
  } catch (error) { toast(errorText(error), 4000); }
  finally { button.disabled = false; }
}));

document.querySelectorAll<HTMLButtonElement>('[data-edit]').forEach(button => button.addEventListener('click', async () => {
  button.disabled = true;
  try { const { post } = await request<{ post: Post }>(`/api/posts/${button.dataset.edit}`); openEditor(post); }
  catch (error) { toast(errorText(error)); }
  finally { button.disabled = false; }
}));
form?.addEventListener('input', () => { dirty = true; });
form?.addEventListener('change', () => { dirty = true; });
document.getElementById('post-status')?.addEventListener('change', updatePublishing);
field('cover_image')?.addEventListener('change', () => showCover(field('cover_image').value));
document.getElementById('close-editor')?.addEventListener('click', closeEditor);
document.getElementById('cancel-editor')?.addEventListener('click', closeEditor);
editor?.addEventListener('cancel', event => { event.preventDefault(); closeEditor(); });
document.getElementById('keep-editing')?.addEventListener('click', () => document.querySelector<HTMLDialogElement>('#discard-dialog')?.close());
document.getElementById('discard-changes')?.addEventListener('click', () => { dirty = false; document.querySelector<HTMLDialogElement>('#discard-dialog')?.close(); editor?.close(); });
window.addEventListener('beforeunload', event => { if (dirty && editor?.open) event.preventDefault(); });

document.getElementById('preview-button')?.addEventListener('click', async event => {
  const button = event.currentTarget as HTMLButtonElement;
  const preview = document.getElementById('content-preview')!;
  const body = document.getElementById('post-body')!;
  if (!preview.hidden) { preview.hidden = true; body.hidden = false; button.textContent = 'Preview'; return; }
  button.disabled = true;
  const sequence = ++previewSequence;
  try {
    const { html } = await request<{ html: string }>('/api/preview', { method: 'POST', body: JSON.stringify({ body: field('body').value, format: field('format').value }) });
    if (sequence !== previewSequence || !editor?.open) return;
    preview.innerHTML = html; preview.hidden = false; body.hidden = true; button.textContent = 'Back to writing';
  } catch (error) { message('post-error', errorText(error)); }
  finally { button.disabled = false; }
});
document.querySelector<HTMLInputElement>('#cover-upload')?.addEventListener('change', async event => {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0]; if (!file) return;
  if (file.size > 8 * 1024 * 1024) { message('upload-status', 'Choose an image smaller than 8 MB.'); input.value = ''; return; }
  const data = new FormData(); data.append('file', file);
  busy = true; input.disabled = true; message('upload-status', 'Uploading your image…');
  (document.getElementById('save-post') as HTMLButtonElement).disabled = true;
  try { const result = await request<{ url: string }>('/api/media', { method: 'POST', body: data }); field('cover_image').value = result.url; showCover(result.url); dirty = true; message('upload-status', 'Image uploaded. Save the post to use it.'); }
  catch (error) { message('upload-status', errorText(error)); }
  finally { busy = false; input.disabled = false; (document.getElementById('save-post') as HTMLButtonElement).disabled = false; input.value = ''; }
});
form?.addEventListener('submit', async event => {
  event.preventDefault(); if (busy) return;
  busy = true; const button = document.getElementById('save-post') as HTMLButtonElement; button.disabled = true; message('post-error');
  const data: Record<string, unknown> = {};
  for (const key of ['title', 'body', 'format', 'category', 'status']) data[key] = field(key).value;
  if (field('excerpt').value.trim()) data.excerpt = field('excerpt').value.trim();
  if (field('slug').value.trim()) data.slug = field('slug').value.trim();
  for (const key of ['cover_image', 'link_url', 'link_label', 'invite_code']) data[key] = field(key).value.trim() || null;
  for (const key of ['offer_start', 'offer_end']) data[key] = field(key).value ? new Date(field(key).value).toISOString() : null;
  data.offer_end_type = field('offer_end_type').value === 'free_until' ? 'free_until' : 'claim_by';
  data.tags = readTags();
  data.pinned = (field('pinned') as HTMLInputElement).checked;
  if (data.status === 'scheduled') data.published_at = currentPost?.published_at && localDate(currentPost.published_at) === field('published_at').value ? currentPost.published_at : new Date(field('published_at').value).toISOString();
  else if (data.status === 'published') data.published_at = currentPost?.published_at && Date.parse(currentPost.published_at) <= Date.now() ? currentPost.published_at : new Date().toISOString();
  else data.published_at = data.status === 'archived' ? currentPost?.published_at ?? null : null;
  if (currentPost) data.expected_updated_at = field('updated_at').value;
  try {
    await request(currentPost ? `/api/posts/${currentPost.id}` : '/api/posts', { method: currentPost ? 'PATCH' : 'POST', body: JSON.stringify(data) });
    dirty = false; editor?.close(); sessionStorage.setItem('studio-notice', data.status === 'archived' ? 'Archive saved. Only you can see it.' : data.status === 'draft' ? 'Draft saved. Only you can see it.' : data.status === 'scheduled' ? 'Post scheduled. It will appear automatically.' : 'Post published. Your wall will refresh shortly.'); location.reload();
  } catch (error) { message('post-error', errorText(error)); }
  finally { busy = false; button.disabled = false; }
});
document.getElementById('delete-post')?.addEventListener('click', () => { if (!busy) document.querySelector<HTMLDialogElement>('#delete-dialog')?.showModal(); });
document.getElementById('cancel-delete')?.addEventListener('click', () => document.querySelector<HTMLDialogElement>('#delete-dialog')?.close());
document.getElementById('confirm-delete')?.addEventListener('click', async event => {
  if (!currentPost || busy) return;
  const button = event.currentTarget as HTMLButtonElement; button.disabled = true; busy = true;
  try { await request(`/api/posts/${currentPost.id}`, { method: 'DELETE' }); dirty = false; sessionStorage.setItem('studio-notice', 'Post deleted.'); location.reload(); }
  catch (error) { document.querySelector<HTMLDialogElement>('#delete-dialog')?.close(); message('post-error', errorText(error)); }
  finally { button.disabled = false; busy = false; }
});
const rankingForm = document.querySelector<HTMLFormElement>('#ranking-form');
const rankingList = document.querySelector<HTMLElement>('#ranking-items');
if (rankingForm && rankingList) {
  const rankingLimit = 8;
  const rankingRows = () => [...rankingList.querySelectorAll<HTMLElement>('.ranking-item')];
  const rankingField = (row: HTMLElement, name: string) => row.querySelector<HTMLInputElement>(`[name="${name}"]`);
  function refreshRanking() {
    const rows = rankingRows();
    rows.forEach((row, index) => {
      const legend = row.querySelector('legend');
      if (legend) legend.textContent = `Rank ${index + 1}`;
      const up = row.querySelector<HTMLButtonElement>('[data-rank-up]');
      const down = row.querySelector<HTMLButtonElement>('[data-rank-down]');
      const remove = row.querySelector<HTMLButtonElement>('[data-rank-remove]');
      if (up) { up.disabled = index === 0; up.setAttribute('aria-label', `Move rank ${index + 1} up`); }
      if (down) { down.disabled = index === rows.length - 1; down.setAttribute('aria-label', `Move rank ${index + 1} down`); }
      if (remove) { remove.disabled = rows.length === 1; remove.setAttribute('aria-label', `Remove rank ${index + 1}`); }
    });
    const add = document.querySelector<HTMLButtonElement>('#add-ranking-item');
    if (add) add.disabled = rows.length >= rankingLimit;
  }
  rankingList.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest('button');
    const row = button?.closest<HTMLElement>('.ranking-item');
    if (!button || !row) return;
    if (button.hasAttribute('data-rank-up') && row.previousElementSibling) rankingList.insertBefore(row, row.previousElementSibling);
    else if (button.hasAttribute('data-rank-down') && row.nextElementSibling) rankingList.insertBefore(row.nextElementSibling, row);
    else if (button.hasAttribute('data-rank-remove') && rankingRows().length > 1) row.remove();
    else return;
    refreshRanking();
  });
  document.querySelector('#add-ranking-item')?.addEventListener('click', () => {
    const rows = rankingRows();
    if (!rows[0] || rows.length >= rankingLimit) return;
    const clone = rows[0].cloneNode(true) as HTMLElement;
    clone.querySelectorAll('input').forEach(input => { input.value = ''; });
    rankingList.appendChild(clone);
    refreshRanking();
    clone.querySelector<HTMLInputElement>('input')?.focus();
  });
  rankingForm.addEventListener('submit', async event => {
    event.preventDefault();
    const button = rankingForm.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (!button || button.disabled) return;
    button.disabled = true;
    message('ranking-error');
    const items = rankingRows().map(row => ({
      name: rankingField(row, 'name')?.value.trim() ?? '',
      tag: rankingField(row, 'tag')?.value.trim() ?? '',
      note: rankingField(row, 'note')?.value.trim() ?? '',
    }));
    const stamp = rankingForm.elements.namedItem('updated_at');
    const data = {
      title: (rankingForm.elements.namedItem('title') as HTMLInputElement).value.trim(),
      best_brain: (rankingForm.elements.namedItem('best_brain') as HTMLInputElement).value.trim(),
      items,
      expected_updated_at: stamp instanceof HTMLInputElement && stamp.value ? stamp.value : null,
    };
    try {
      const saved = await request<{ updated_at?: string }>('/api/rankings/coding-agents', { method: 'PUT', body: JSON.stringify(data) });
      if (stamp instanceof HTMLInputElement && typeof saved.updated_at === 'string') stamp.value = saved.updated_at;
      toast('Ranking saved. Thoughts will refresh shortly.');
    } catch (error) { message('ranking-error', errorText(error)); }
    finally { button.disabled = false; refreshRanking(); }
  });
  refreshRanking();
}
const claimedForm = document.querySelector<HTMLFormElement>('#claimed-form');
if (claimedForm) {
  const form = claimedForm;
  const claimedField = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
  const preview = document.querySelector<HTMLImageElement>('#claimed-logo-preview');
  const cancel = document.querySelector<HTMLButtonElement>('#claimed-cancel');
  const title = document.querySelector<HTMLElement>('#claimed-form-title');
  function showClaimedLogo(url: string) {
    if (!preview) return;
    let allowed = false;
    try { const parsed = new URL(url, location.origin); allowed = !!url && (parsed.protocol === 'https:' || parsed.origin === location.origin && /^\/(media|claimed)\//.test(parsed.pathname)); } catch { /* Keep the typed value for correction. */ }
    preview.hidden = !allowed;
    if (allowed) preview.src = url; else preview.removeAttribute('src');
  }
  function resetClaimedForm() {
    form.reset();
    claimedField('id').value = '';
    claimedField('updated_at').value = '';
    if (title) title.textContent = 'Add a claimed offer';
    if (cancel) cancel.hidden = true;
    showClaimedLogo('');
    message('claimed-error');
    message('claimed-upload-status');
  }
  claimedField('logo')?.addEventListener('change', () => showClaimedLogo(claimedField('logo').value));
  cancel?.addEventListener('click', resetClaimedForm);
  document.querySelectorAll<HTMLButtonElement>('[data-claimed-edit]').forEach(button => button.addEventListener('click', () => {
    const row = button.closest<HTMLElement>('[data-claimed]');
    if (!row) return;
    claimedField('id').value = row.dataset.claimed || '';
    claimedField('updated_at').value = row.dataset.version || '';
    claimedField('title').value = row.dataset.title || '';
    claimedField('ends_on').value = row.dataset.ends || '';
    claimedField('logo').value = row.dataset.logo || '';
    if (title) title.textContent = 'Edit claimed offer';
    if (cancel) cancel.hidden = false;
    showClaimedLogo(claimedField('logo').value);
    claimedField('title').focus();
  }));
  document.querySelectorAll<HTMLButtonElement>('[data-claimed-remove]').forEach(button => button.addEventListener('click', async () => {
    const row = button.closest<HTMLElement>('[data-claimed]');
    if (!row || !confirm(`Remove “${row.dataset.title}” from Claimed?`)) return;
    button.disabled = true;
    try {
      await request(`/api/claimed/${row.dataset.claimed}`, { method: 'DELETE', headers: { 'If-Match': `"${row.dataset.version}"` } });
      sessionStorage.setItem('studio-notice', 'Claimed offer removed.');
      location.reload();
    } catch (error) { toast(errorText(error), 4000); button.disabled = false; }
  }));
  document.querySelector<HTMLInputElement>('#claimed-logo-upload')?.addEventListener('change', async event => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0]; if (!file) return;
    if (file.size > 8 * 1024 * 1024) { message('claimed-upload-status', 'Choose an image smaller than 8 MB.'); input.value = ''; return; }
    const data = new FormData(); data.append('file', file);
    input.disabled = true; message('claimed-upload-status', 'Uploading your logo…');
    try {
      const result = await request<{ url: string }>('/api/media', { method: 'POST', body: data });
      claimedField('logo').value = result.url; showClaimedLogo(result.url); message('claimed-upload-status', 'Logo uploaded. Save the claimed offer to use it.');
    } catch (error) { message('claimed-upload-status', errorText(error)); }
    finally { input.disabled = false; input.value = ''; }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = document.getElementById('claimed-save') as HTMLButtonElement;
    button.disabled = true; message('claimed-error');
    const id = claimedField('id').value;
    const data: Record<string, unknown> = { title: claimedField('title').value.trim(), ends_on: claimedField('ends_on').value, logo: claimedField('logo').value.trim() };
    if (id) data.expected_updated_at = claimedField('updated_at').value;
    try {
      await request<{ claimed: ClaimedEntry }>(id ? `/api/claimed/${id}` : '/api/claimed', { method: id ? 'PATCH' : 'POST', body: JSON.stringify(data) });
      sessionStorage.setItem('studio-notice', id ? 'Claimed offer updated.' : 'Claimed offer added.');
      location.reload();
    } catch (error) { message('claimed-error', errorText(error)); button.disabled = false; }
  });
}
try { const notice = sessionStorage.getItem('studio-notice'); if (notice) { toast(notice); sessionStorage.removeItem('studio-notice'); } } catch {}
