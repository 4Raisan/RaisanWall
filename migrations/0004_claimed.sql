CREATE TABLE IF NOT EXISTS claimed (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  ends_on TEXT NOT NULL,
  logo TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS claimed_ends_on ON claimed(ends_on, title);

-- Claimed writes invalidate the same cleanup snapshot used by posts.
CREATE TRIGGER IF NOT EXISTS claimed_revision_insert AFTER INSERT ON claimed BEGIN
  UPDATE posts_revision SET version = version + 1 WHERE id = 1;
END;
CREATE TRIGGER IF NOT EXISTS claimed_revision_update AFTER UPDATE ON claimed BEGIN
  UPDATE posts_revision SET version = version + 1 WHERE id = 1;
END;
CREATE TRIGGER IF NOT EXISTS claimed_revision_delete AFTER DELETE ON claimed BEGIN
  UPDATE posts_revision SET version = version + 1 WHERE id = 1;
END;

-- Seed once. Deleting the entry later leaves the marker, so it will not return.
INSERT INTO claimed (id, title, ends_on, logo, created_at, updated_at)
SELECT
  'a1c1a1ed-0000-4000-8000-00000000c1a1',
  'PopVPN Premium',
  '2027-06-13',
  '/claimed/popvpn.png',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE NOT EXISTS (SELECT 1 FROM settings WHERE key = 'claimed_seed_popvpn');
INSERT OR IGNORE INTO settings(key, value) VALUES ('claimed_seed_popvpn', '1');
