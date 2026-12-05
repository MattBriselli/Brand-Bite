-- Lightweight daily-aggregated outbound product/deal link click telemetry (Zero PII)
CREATE TABLE IF NOT EXISTS outbound_clicks_daily (
  day_bucket TEXT NOT NULL,
  surface TEXT NOT NULL,
  brand_slug TEXT NOT NULL,
  item_slug TEXT NOT NULL DEFAULT '',
  target_host TEXT NOT NULL DEFAULT '',
  clicks INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (day_bucket, surface, brand_slug, item_slug, target_host)
);

CREATE INDEX IF NOT EXISTS idx_outbound_clicks_daily_day
  ON outbound_clicks_daily (day_bucket DESC);
