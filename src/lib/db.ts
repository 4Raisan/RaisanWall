import { supportedTopics } from './topics';
import { authorBio, authorGithub, authorName, defaultTagline, legacyAuthor } from './author';
import { CODING_AGENT_RANKING_KEY, defaultCodingAgentRanking } from './ranking';
import { CLAIMED_LIMIT, claimedMediaKey } from './claimed';
import { CATEGORIES, ENDING_COUNTS, type ClaimedEntry, type CodingAgentRanking, type Post, type PostQuery, type PostsResult, type RankingWrite, type Settings, type Stats, type ValidatedClaimed, type ValidatedPost } from './types';
import { HttpError, parseStoredRanking, validateQuery } from './validation';
import { mediaWritable, referencedMedia } from './offer-lifecycle';

interface PostRow extends Omit<Post, 'tags' | 'pinned' | 'offer_end_type'> { tags: string; pinned: number; offer_end_type?: string | null }
function toPost(row: PostRow): Post {
  return { ...row, tags: JSON.parse(row.tags), pinned: row.pinned === 1, offer_end_type: row.offer_end_type === 'free_until' ? 'free_until' : 'claim_by' };
}
function missingOfferEndType(error: unknown): boolean {
  return error instanceof Error && /(?:no such column:.*offer_end_type|no column named offer_end_type)/i.test(`${error.message} ${error.cause ?? ''}`);
}
const visible = "status IN ('published', 'scheduled') AND published_at IS NOT NULL AND julianday(published_at) <= julianday(?)";
const activeOffers = `${visible}
  AND (offer_start IS NULL OR julianday(offer_start) <= julianday(?))
  AND (offer_end IS NULL OR julianday(offer_end) > julianday(?))`;

export async function getPosts(db: D1Database, query: PostQuery = {}): Promise<PostsResult> {
  const options = validateQuery(query);
  const clauses: string[] = [];
  const bindings: (string | number)[] = [];
  const now = new Date().toISOString();
  if (!options.studio) { clauses.push(visible); bindings.push(now); }
  else if (options.status === 'working') clauses.push("status <> 'archived'");
  else if (options.status) { clauses.push('status = ?'); bindings.push(options.status); }
  if (options.category) { clauses.push('category = ?'); bindings.push(options.category); }
  const topic = supportedTopics.find(item => item.id === options.topic);
  if (topic) {
    clauses.push(`EXISTS (SELECT 1 FROM json_each(?) AS term
      WHERE instr(replace(lower(posts.title || ' ' || posts.tags || ' ' || posts.category), '-', ' '), term.value) > 0)`);
    bindings.push(JSON.stringify([topic.id.replaceAll('-', ' '), ...topic.terms]));
  }
  if (options.tag) { clauses.push('EXISTS (SELECT 1 FROM json_each(posts.tags) WHERE json_each.value = ?)'); bindings.push(options.tag); }
  if (options.q) {
    const term = `%${options.q.replace(/[\\%_]/g, '\\$&')}%`;
    clauses.push("(title LIKE ? ESCAPE '\\' OR excerpt LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\')");
    bindings.push(term, term, term);
  }
  const where = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '';
  // Only these hard-coded orderings and predicates can become SQL syntax.
  const direction = options.sort === 'oldest' ? 'ASC' : 'DESC';
  // Public newest: posts first published in the last 48 hours, then older pinned posts, then the rest.
  // Fresh pinned posts stay in the first group so they are not listed twice.
  const freshFirst = !options.studio && options.sort === 'newest';
  const order = freshFirst
    ? `CASE WHEN julianday(COALESCE(published_at, created_at)) >= julianday(?) - 2 THEN 0 WHEN pinned = 1 THEN 1 ELSE 2 END, COALESCE(published_at, created_at) DESC, id DESC`
    : `COALESCE(published_at, created_at) ${direction}, id ${direction}`;
  const results = await db.batch([
    db.prepare(`SELECT COUNT(*) AS total FROM posts${where}`).bind(...bindings),
    db.prepare(`SELECT * FROM posts${where} ORDER BY ${order} LIMIT ? OFFSET ?`)
      .bind(...bindings, ...(freshFirst ? [now] : []), options.limit, (options.page - 1) * options.limit),
  ]);
  const total = Number((results[0].results[0] as { total: number }).total);
  return { posts: (results[1].results as unknown as PostRow[]).map(toPost), total, page: options.page, pages: Math.ceil(total / options.limit) };
}

export async function getPostBySlug(db: D1Database, slug: string): Promise<Post | null> {
  const row = await db.prepare(`SELECT * FROM posts WHERE slug = ? AND ${visible}`).bind(slug, new Date().toISOString()).first<PostRow>();
  return row ? toPost(row) : null;
}

export async function getEndingOffers(db: D1Database, now = new Date(), slots: typeof ENDING_COUNTS[number] = 3) {
  const timestamp = now.toISOString();
  const query = (withType: boolean) => `
    WITH candidates AS (
      SELECT id, slug, title, offer_end, ${withType ? 'offer_end_type, ' : ''}cover_image, category,
        EXISTS(SELECT 1 FROM settings WHERE key = 'ending:' || posts.id) AS marked
      FROM posts WHERE ${activeOffers}
    ), ranked AS (
      SELECT *, ROW_NUMBER() OVER (ORDER BY marked DESC, offer_end IS NULL, julianday(offer_end), id) AS position
      FROM candidates WHERE marked OR offer_end IS NOT NULL
    )
    SELECT * FROM ranked WHERE marked OR position <= ? ORDER BY position
  `;
  const read = async (withType: boolean) => {
    const { results } = await db.prepare(query(withType)).bind(timestamp, timestamp, timestamp, slots)
      .all<Pick<Post, 'slug' | 'title' | 'offer_end' | 'cover_image' | 'category'> & { offer_end_type?: string | null }>();
    return results.map(row => ({ ...row, offer_end_type: row.offer_end_type === 'free_until' ? 'free_until' as const : 'claim_by' as const }));
  };
  try { return await read(true); }
  catch (error) {
    if (missingOfferEndType(error)) return read(false);
    throw error;
  }
}

export async function getHotOffers(db: D1Database, now = new Date()) {
  const timestamp = now.toISOString();
  const { results } = await db.prepare(`
    SELECT slug, title, cover_image, category, pinned FROM posts
    WHERE ${activeOffers}
      AND EXISTS(SELECT 1 FROM settings WHERE key = 'hot:' || posts.id)
    ORDER BY pinned DESC, julianday(published_at) DESC, id DESC
  `).bind(timestamp, timestamp, timestamp).all<Pick<Post, 'slug' | 'title' | 'cover_image' | 'category'> & { pinned: number }>();
  return results;
}

// The sitemap needs a consistent list of public URLs, without loading full article bodies.
export async function getSitemapPosts(db: D1Database, now = new Date()) {
  const { results } = await db.prepare(`SELECT slug, category, published_at, updated_at FROM posts
    WHERE ${visible} ORDER BY slug`).bind(now.toISOString())
    .all<Pick<Post, 'slug' | 'category' | 'published_at' | 'updated_at'>>();
  return results;
}

export async function getCategoryCounts(db: D1Database, now = new Date()) {
  const { results } = await db.prepare(`SELECT category, COUNT(*) AS count FROM posts WHERE ${visible} GROUP BY category`)
    .bind(now.toISOString()).all<{ category: string; count: number }>();
  return results;
}

export async function getPostById(db: D1Database, id: string, includePrivate = false): Promise<Post | null> {
  const statement = includePrivate
    ? db.prepare('SELECT * FROM posts WHERE id = ?').bind(id)
    : db.prepare(`SELECT * FROM posts WHERE id = ? AND ${visible}`).bind(id, new Date().toISOString());
  const row = await statement.first<PostRow>();
  return row ? toPost(row) : null;
}

const columns = [
  'slug', 'title', 'excerpt', 'body', 'format', 'category', 'tags', 'cover_image',
  'link_url', 'link_label', 'invite_code', 'offer_start', 'offer_end', 'offer_end_type', 'status', 'published_at', 'pinned',
] as const;
function writeColumns(includeType: boolean) {
  return includeType ? columns : columns.filter(key => key !== 'offer_end_type');
}
function values(post: ValidatedPost, includeType = true): (string | number | null)[] {
  return writeColumns(includeType).map(key => key === 'tags' ? JSON.stringify(post.tags) : key === 'pinned' ? Number(post.pinned) : post[key]) as (string | number | null)[];
}
function databaseError(error: unknown): never {
  if (error instanceof Error && /UNIQUE constraint failed: posts\.slug/i.test(error.message + String(error.cause ?? ''))) {
    throw new HttpError('That slug is already in use.', 409);
  }
  throw error;
}
function requireOfferEndTypeColumn(data: ValidatedPost): void {
  if (data.offer_end_type === 'free_until') {
    throw new HttpError('Apply the offer_end_type migration before saving a free-until offer.', 503);
  }
}

export async function createPost(db: D1Database, data: ValidatedPost): Promise<Post> {
  const now = new Date().toISOString();
  const post: Post = { ...data, id: crypto.randomUUID(), created_at: now, updated_at: now };
  const insert = async (includeType: boolean) => {
    const cols = writeColumns(includeType);
    const inserted = await db.prepare(`INSERT INTO posts (id, ${cols.join(', ')}, created_at, updated_at)
      SELECT ${Array(cols.length + 3).fill('?').join(', ')} WHERE ${mediaWritable} RETURNING id`)
      .bind(post.id, ...values(data, includeType), now, now, JSON.stringify(referencedMedia(data))).first();
    if (!inserted) throw new HttpError('An image has been retired for cleanup. Upload it again before attaching it.', 409);
  };
  try { await insert(true); }
  catch (error) {
    if (!missingOfferEndType(error)) databaseError(error);
    requireOfferEndTypeColumn(data);
    try { await insert(false); }
    catch (retryError) { databaseError(retryError); }
  }
  return post;
}

export async function updatePost(db: D1Database, existing: Post, data: ValidatedPost): Promise<Post> {
  // Advance the version even for same-millisecond writes or a clock moving backwards.
  const now = new Date(Math.max(Date.now(), Date.parse(existing.updated_at) + 1)).toISOString();
  const update = async (includeType: boolean) => {
    const cols = writeColumns(includeType);
    return await db.prepare(`UPDATE posts SET ${cols.map(key => `${key} = ?`).join(', ')}, updated_at = ? WHERE id = ? AND updated_at = ? AND ${mediaWritable} RETURNING *`)
      .bind(...values(data, includeType), now, existing.id, existing.updated_at, JSON.stringify(referencedMedia(data))).first<PostRow>();
  };
  try {
    let row = await update(true);
    if (!row) {
      const exists = await db.prepare('SELECT updated_at FROM posts WHERE id = ?').bind(existing.id).first<{ updated_at: string }>();
      if (exists?.updated_at === existing.updated_at) throw new HttpError('An image has been retired for cleanup. Upload it again before attaching it.', 409);
      if (exists) throw new HttpError('Post has changed. Reload and try again.', 409);
      throw new HttpError('Post not found.', 404);
    }
    return toPost(row);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (!missingOfferEndType(error)) return databaseError(error);
    requireOfferEndTypeColumn(data);
    try {
      const row = await update(false);
      if (!row) {
        const exists = await db.prepare('SELECT updated_at FROM posts WHERE id = ?').bind(existing.id).first<{ updated_at: string }>();
        if (exists?.updated_at === existing.updated_at) throw new HttpError('An image has been retired for cleanup. Upload it again before attaching it.', 409);
        if (exists) throw new HttpError('Post has changed. Reload and try again.', 409);
        throw new HttpError('Post not found.', 404);
      }
      return toPost(row);
    } catch (retryError) {
      if (retryError instanceof HttpError) throw retryError;
      return databaseError(retryError);
    }
  }
}

export async function deletePost(db: D1Database, id: string, version?: string): Promise<void> {
  const [result] = await db.batch([
    db.prepare('DELETE FROM posts WHERE id = ? AND (? IS NULL OR updated_at = ?)').bind(id, version ?? null, version ?? null),
    db.prepare('DELETE FROM settings WHERE changes() > 0 AND key IN (?, ?)').bind(`hot:${id}`, `ending:${id}`),
  ]);
  if (!result.meta.changes && version) throw new HttpError('Post changed or was removed. Reload and try again.', 409);
  if (!result.meta.changes) throw new HttpError('Post not found.', 404);
}

// Independent keys let two Studio actions change different posts without overwriting a list.
export async function setFeature(db: D1Database, id: string, feature: 'hot' | 'ending', enabled: boolean) {
  const key = `${feature}:${id}`;
  if (enabled) {
    const result = await db.prepare(`INSERT INTO settings(key, value)
      SELECT ?, '1' FROM posts WHERE id = ? ON CONFLICT(key) DO UPDATE SET value = excluded.value`)
      .bind(key, id).run();
    if (!result.meta.changes) throw new HttpError('Post not found.', 404);
  } else {
    await db.prepare('DELETE FROM settings WHERE key = ?').bind(key).run();
  }
}

export async function getFeatures(db: D1Database, ids: string[]) {
  const keys = ids.flatMap(id => [`hot:${id}`, `ending:${id}`]);
  const rows = await db.prepare('SELECT key FROM settings WHERE key IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify(keys)).all<{ key: string }>();
  return new Set(rows.results.map(row => row.key));
}

export async function getSettings(db: D1Database): Promise<Settings> {
  const defaults: Settings = {
    default_theme: 'ocean', hot_count: 'all', ending_count: '3', site_name: 'RaisanWall', tagline: defaultTagline,
    description: 'Discover useful apps, AI experiments, games, good deals, and thoughts worth sharing.',
    author_name: authorName, author_bio: authorBio,
    launch_date: new Date().toISOString(), github_url: authorGithub, contact_url: '',
  };
  const rows = await db.prepare(`SELECT key, value FROM settings WHERE key NOT GLOB 'hot:*' AND key NOT GLOB 'ending:*'`).all<{ key: string; value: string }>();
  for (const row of rows.results) if (Object.hasOwn(defaults, row.key)) defaults[row.key as keyof Settings] = row.value;
  if (defaults.author_name === legacyAuthor.author_name) defaults.author_name = authorName;
  if (defaults.author_bio === legacyAuthor.author_bio) defaults.author_bio = authorBio;
  if (defaults.tagline === legacyAuthor.tagline) defaults.tagline = defaultTagline;
  if (!defaults.github_url.trim()) defaults.github_url = authorGithub;
  return defaults;
}

/** Reads the saved ranking. Throws if the database is unavailable. Unreadable JSON uses the built-in list. */
export async function readCodingAgentRanking(db: D1Database): Promise<CodingAgentRanking> {
  const row = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(CODING_AGENT_RANKING_KEY).first<{ value: string }>();
  if (!row) return defaultCodingAgentRanking();
  return parseStoredRanking(row.value) ?? defaultCodingAgentRanking();
}

/** Public ranking. Missing, unreadable, or unavailable storage falls back to the built-in list. */
export async function getCodingAgentRanking(db: D1Database): Promise<CodingAgentRanking> {
  try { return await readCodingAgentRanking(db); }
  catch { return defaultCodingAgentRanking(); }
}

/** Upsert the ranking JSON. Other settings rows and every post are left untouched. */
export async function saveCodingAgentRanking(db: D1Database, draft: RankingWrite): Promise<CodingAgentRanking> {
  const row = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(CODING_AGENT_RANKING_KEY).first<{ value: string }>();
  const currentUpdated = row ? (parseStoredRanking(row.value)?.updated_at ?? null) : null;
  if (draft.expected_updated_at !== undefined && draft.expected_updated_at !== currentUpdated) {
    throw new HttpError('Ranking has changed. Reload and try again.', 409);
  }
  const previous = Date.parse(currentUpdated ?? '');
  const updated_at = new Date(Math.max(Date.now(), (Number.isFinite(previous) ? previous : 0) + (row ? 1 : 0))).toISOString();
  const stored: CodingAgentRanking = { title: draft.title, best_brain: draft.best_brain, items: draft.items, updated_at };
  const payload = JSON.stringify(stored);
  if (!row) {
    try {
      await db.prepare('INSERT INTO settings(key, value) VALUES (?, ?)').bind(CODING_AGENT_RANKING_KEY, payload).run();
    } catch (error) {
      if (error instanceof Error && /UNIQUE constraint failed/i.test(`${error.message} ${error.cause ?? ''}`)) {
        throw new HttpError('Ranking has changed. Reload and try again.', 409);
      }
      throw error;
    }
    return stored;
  }
  const updated = await db.prepare('UPDATE settings SET value = ? WHERE key = ? AND value = ?').bind(payload, CODING_AGENT_RANKING_KEY, row.value).run();
  if (!updated.meta.changes) throw new HttpError('Ranking has changed. Reload and try again.', 409);
  return stored;
}

export async function updateSettings(db: D1Database, data: Partial<Settings>): Promise<Settings> {
  const allowed = ['default_theme', 'hot_count', 'ending_count', 'site_name', 'tagline', 'description', 'author_name', 'author_bio', 'launch_date', 'github_url', 'contact_url'];
  const statements = Object.entries(data).filter(([key]) => allowed.includes(key)).map(([key, value]) =>
    db.prepare('INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, value));
  if (statements.length) await db.batch(statements);
  return getSettings(db);
}

export async function getStats(db: D1Database): Promise<Stats> {
  const now = new Date().toISOString();
  const [settings, results] = await Promise.all([
    getSettings(db),
    db.batch([
      db.prepare(`SELECT COUNT(*) AS posts, MAX(updated_at) AS last_updated FROM posts WHERE ${visible}`).bind(now),
      db.prepare('SELECT COALESCE(SUM(views), 0) AS visits FROM visits_daily'),
      db.prepare(`SELECT category, COUNT(*) AS count FROM posts WHERE ${visible} GROUP BY category`).bind(now),
    ]),
  ]);
  const totals = results[0].results[0] as { posts: number; last_updated: string | null };
  const counts = results[2].results as { category: string; count: number }[];
  return {
    posts: Number(totals.posts), visits: Number((results[1].results[0] as { visits: number }).visits),
    started_at: settings.launch_date, last_updated: totals.last_updated,
    categories: CATEGORIES.map(category => ({ category, count: Number(counts.find(row => row.category === category)?.count ?? 0) })),
  };
}

const claimedMediaWritable = `NOT EXISTS (SELECT 1 FROM media_cleanup WHERE state IN ('claimed', 'deleted') AND key = ?)`;

async function assertClaimedLogoWritable(db: D1Database, logo: string): Promise<void> {
  const key = claimedMediaKey(logo);
  if (!key) return;
  const retired = await db.prepare(`SELECT 1 FROM media_cleanup WHERE state IN ('claimed', 'deleted') AND key = ?`).bind(key).first();
  if (retired) throw new HttpError('An image has been retired for cleanup. Upload it again before attaching it.', 409);
}

async function queueUnusedClaimedMedia(db: D1Database, logo: string): Promise<void> {
  const key = claimedMediaKey(logo);
  if (!key) return;
  const path = `/media/${key}`;
  await db.prepare(`INSERT OR IGNORE INTO media_cleanup(key)
    SELECT ? WHERE NOT EXISTS (SELECT 1 FROM claimed WHERE logo = ?)
      AND NOT EXISTS (
        SELECT 1 FROM posts WHERE cover_image = ? OR instr(body, ?) > 0 OR link_url = ?
      )`).bind(key, path, path, path, path).run();
}

export async function getClaimed(db: D1Database): Promise<ClaimedEntry[]> {
  try {
    const { results } = await db.prepare('SELECT id, title, ends_on, logo, created_at, updated_at FROM claimed ORDER BY ends_on, title, id')
      .all<ClaimedEntry>();
    return results;
  } catch (error) {
    if (error instanceof Error && /no such table: claimed/i.test(`${error.message} ${error.cause ?? ''}`)) return [];
    throw error;
  }
}

export async function getClaimedById(db: D1Database, id: string): Promise<ClaimedEntry | null> {
  return await db.prepare('SELECT id, title, ends_on, logo, created_at, updated_at FROM claimed WHERE id = ?').bind(id).first<ClaimedEntry>();
}

export async function claimedLogoIsPublic(db: D1Database, path: string): Promise<boolean> {
  try {
    return Boolean(await db.prepare('SELECT 1 FROM claimed WHERE logo = ? LIMIT 1').bind(path).first());
  } catch (error) {
    if (error instanceof Error && /no such table: claimed/i.test(`${error.message} ${error.cause ?? ''}`)) return false;
    throw error;
  }
}

export async function claimedMediaKeys(db: D1Database): Promise<string[]> {
  try {
    const { results } = await db.prepare('SELECT logo FROM claimed').all<{ logo: string }>();
    return results.map(row => claimedMediaKey(row.logo)).filter((key): key is string => Boolean(key));
  } catch (error) {
    if (error instanceof Error && /no such table: claimed/i.test(`${error.message} ${error.cause ?? ''}`)) return [];
    throw error;
  }
}

export async function createClaimed(db: D1Database, data: ValidatedClaimed): Promise<ClaimedEntry> {
  const count = await db.prepare('SELECT COUNT(*) AS total FROM claimed').first<{ total: number }>();
  if (Number(count?.total ?? 0) >= CLAIMED_LIMIT) throw new HttpError(`Claimed can hold at most ${CLAIMED_LIMIT} entries.`);
  await assertClaimedLogoWritable(db, data.logo);
  const now = new Date().toISOString();
  const entry: ClaimedEntry = { ...data, id: crypto.randomUUID(), created_at: now, updated_at: now };
  const key = claimedMediaKey(data.logo) ?? '';
  const inserted = await db.prepare(`INSERT INTO claimed (id, title, ends_on, logo, created_at, updated_at)
    SELECT ?, ?, ?, ?, ?, ? WHERE ? = '' OR ${claimedMediaWritable} RETURNING id`)
    .bind(entry.id, data.title, data.ends_on, data.logo, now, now, key, key).first();
  if (!inserted) throw new HttpError('An image has been retired for cleanup. Upload it again before attaching it.', 409);
  return entry;
}

export async function updateClaimed(db: D1Database, existing: ClaimedEntry, data: ValidatedClaimed): Promise<ClaimedEntry> {
  await assertClaimedLogoWritable(db, data.logo);
  const now = new Date(Math.max(Date.now(), Date.parse(existing.updated_at) + 1)).toISOString();
  const key = claimedMediaKey(data.logo) ?? '';
  const row = await db.prepare(`UPDATE claimed SET title = ?, ends_on = ?, logo = ?, updated_at = ?
    WHERE id = ? AND updated_at = ? AND (? = '' OR ${claimedMediaWritable}) RETURNING id, title, ends_on, logo, created_at, updated_at`)
    .bind(data.title, data.ends_on, data.logo, now, existing.id, existing.updated_at, key, key).first<ClaimedEntry>();
  if (!row) {
    const current = await getClaimedById(db, existing.id);
    if (current?.updated_at === existing.updated_at) throw new HttpError('An image has been retired for cleanup. Upload it again before attaching it.', 409);
    if (current) throw new HttpError('Claimed entry has changed. Reload and try again.', 409);
    throw new HttpError('Claimed entry not found.', 404);
  }
  if (existing.logo !== data.logo) await queueUnusedClaimedMedia(db, existing.logo);
  return row;
}

export async function deleteClaimed(db: D1Database, id: string, version?: string): Promise<void> {
  const existing = await getClaimedById(db, id);
  if (!existing) throw new HttpError('Claimed entry not found.', 404);
  const result = await db.prepare('DELETE FROM claimed WHERE id = ? AND (? IS NULL OR updated_at = ?)')
    .bind(id, version ?? null, version ?? null).run();
  if (!result.meta.changes && version) throw new HttpError('Claimed entry changed or was removed. Reload and try again.', 409);
  if (!result.meta.changes) throw new HttpError('Claimed entry not found.', 404);
  await queueUnusedClaimedMedia(db, existing.logo);
}

/** Reserve before checking credentials, so concurrent attempts cannot bypass the limit. */
export async function reserveLoginAttempt(db: D1Database, key: string, now = Date.now()): Promise<boolean> {
  const seconds = Math.floor(now / 1000);
  const results = await db.batch([
    db.prepare('DELETE FROM auth_attempts WHERE window_start <= ?').bind(seconds - 172800),
    db.prepare(`INSERT INTO auth_attempts(key, failures, window_start) VALUES (?, 1, ?)
      ON CONFLICT(key) DO UPDATE SET
        failures = CASE WHEN window_start <= ? THEN 1 ELSE failures + 1 END,
        window_start = CASE WHEN window_start <= ? THEN excluded.window_start ELSE window_start END
      WHERE window_start <= ? OR failures < 5 RETURNING failures`)
      .bind(key, seconds, seconds - 900, seconds - 900, seconds - 900),
  ]);
  return results[1].results.length > 0;
}

export async function clearLoginAttempts(db: D1Database, key: string): Promise<void> {
  await db.prepare('DELETE FROM auth_attempts WHERE key = ?').bind(key).run();
}

/** Transactional, one recorded page view per salted visitor/path/minute key. */
export async function recordVisit(db: D1Database, key: string, now = Date.now()): Promise<boolean> {
  const seconds = Math.floor(now / 1000);
  const day = new Date(now).toISOString().slice(0, 10);
  const results = await db.batch([
    db.prepare('DELETE FROM visit_limits WHERE expires_at <= ?').bind(seconds),
    db.prepare('INSERT INTO visit_limits(key, expires_at) VALUES (?, ?) ON CONFLICT(key) DO NOTHING').bind(key, (Math.floor(seconds / 60) + 1) * 60),
    // changes() is connection-local and D1 batch executes sequentially in a transaction.
    db.prepare(`INSERT INTO visits_daily(day, views) SELECT ?, 1 WHERE changes() = 1
      ON CONFLICT(day) DO UPDATE SET views = views + 1`).bind(day),
  ]);
  return results[2].meta.changes > 0;
}
