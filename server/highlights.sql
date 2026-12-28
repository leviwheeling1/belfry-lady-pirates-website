CREATE TABLE IF NOT EXISTS lp_highlights (
  id text PRIMARY KEY CHECK (id ~ '^[a-f0-9]{24}$'),
  metadata jsonb NOT NULL CHECK (metadata->>'id' = id),
  edits jsonb NOT NULL DEFAULT '{}',
  pinned boolean NOT NULL DEFAULT false,
  hidden boolean NOT NULL DEFAULT false,
  revision integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS lp_highlight_sync (
  org integer PRIMARY KEY CHECK (org = 21194),
  token uuid,
  last_attempt timestamptz,
  last_success timestamptz,
  next_at timestamptz NOT NULL DEFAULT now(),
  retry_at timestamptz,
  issue text,
  etag text,
  source_key text
);
INSERT INTO lp_highlight_sync(org) VALUES (21194) ON CONFLICT DO NOTHING;
