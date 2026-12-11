ALTER TABLE suggestions ADD COLUMN sent_at TEXT;
ALTER TABLE suggestions ADD COLUMN sent_by TEXT;
ALTER TABLE suggestions ADD COLUMN sent_by_user_id TEXT REFERENCES app_users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_suggestions_sent_at ON suggestions(sent_at);
