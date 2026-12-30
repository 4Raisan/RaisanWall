-- Existing posts keep every stored field. The new column defaults to claim_by.
ALTER TABLE posts ADD COLUMN offer_end_type TEXT NOT NULL DEFAULT 'claim_by'
  CHECK (offer_end_type IN ('claim_by', 'free_until'));
