export interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  ADMIN_PASSWORD: string;
  AGENT_TOKEN: string;
  SESSION_SECRET: string;
}

export const CATEGORIES = ['AI & tech', 'Apps', 'Games', 'Offers', 'Thoughts'] as const;
export const FORMATS = ['markdown', 'html'] as const;
export const STATUSES = ['draft', 'published', 'scheduled', 'archived'] as const;
export const OFFER_END_TYPES = ['claim_by', 'free_until'] as const;
export type Category = (typeof CATEGORIES)[number];
export type PostFormat = (typeof FORMATS)[number];
export type PostStatus = (typeof STATUSES)[number];
export type OfferEndType = (typeof OFFER_END_TYPES)[number];

export interface Post {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  format: PostFormat;
  category: Category;
  tags: string[];
  cover_image: string | null;
  link_url: string | null;
  link_label: string | null;
  invite_code: string | null;
  offer_start: string | null;
  offer_end: string | null;
  offer_end_type: OfferEndType;
  status: PostStatus;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  pinned: boolean;
}

export type PostInput = Pick<Post, 'title' | 'body'> &
  Partial<Omit<Post, 'id' | 'title' | 'body' | 'created_at' | 'updated_at'>>;
export type ValidatedPost = Omit<Post, 'id' | 'created_at' | 'updated_at'>;
export interface PostQuery {
  topic?: string;
  category?: string;
  q?: string;
  tag?: string;
  sort?: string;
  page?: number;
  limit?: number;
  studio?: boolean;
  status?: string;
}
export interface PostsResult {
  posts: Post[];
  total: number;
  page: number;
  pages: number;
}
export const ENDING_COUNTS = [3, 4, 5, 7] as const;
export const THEMES = ['signal-yellow', 'white', 'dark', 'ocean', 'orchid', 'terminal', 'ember'] as const;
export const themeLabel = (key: string) => key.split('-').map(word => word[0].toUpperCase() + word.slice(1)).join(' ');

export interface Settings {
  default_theme: string;
  hot_count: string;
  ending_count: string;
  site_name: string;
  tagline: string;
  description: string;
  author_name: string;
  author_bio: string;
  launch_date: string;
  github_url: string;
  contact_url: string;
}
export interface Stats {
  posts: number;
  visits: number;
  started_at: string;
  last_updated: string | null;
  categories: { category: string; count: number }[];
}

/** One row in the public coding-agent ranking. Rank is the array position, starting at 1. */
export interface RankingItem {
  name: string;
  note: string;
  tag: string;
}

/** Thoughts leaderboard. `updated_at` is null until somebody saves over the built-in default. */
export interface CodingAgentRanking {
  title: string;
  best_brain: string;
  items: RankingItem[];
  updated_at: string | null;
}

export interface RankingWrite {
  title: string;
  best_brain: string;
  items: RankingItem[];
  expected_updated_at: string | null | undefined;
}

/** One offer Rashen has claimed. Public cards show only logo, title, and end date. */
export interface ClaimedEntry {
  id: string;
  title: string;
  ends_on: string;
  logo: string;
  created_at: string;
  updated_at: string;
}

export type ValidatedClaimed = Pick<ClaimedEntry, 'title' | 'ends_on' | 'logo'>;

