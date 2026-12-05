-- Individual flavor & drop ratings (Crumbl weekly cookies, Specials flavors, Originals)
CREATE TABLE IF NOT EXISTS item_ratings (
  item_id TEXT NOT NULL,
  flavor_key TEXT NOT NULL DEFAULT 'overall',
  brand_slug TEXT NOT NULL DEFAULT 'industry-wire',
  voter_hash TEXT NOT NULL,
  user_id TEXT,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (item_id, flavor_key, voter_hash)
);

CREATE INDEX IF NOT EXISTS idx_item_ratings_item ON item_ratings (item_id, flavor_key);
CREATE INDEX IF NOT EXISTS idx_item_ratings_voter ON item_ratings (voter_hash, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_item_ratings_brand ON item_ratings (brand_slug, rating DESC);
