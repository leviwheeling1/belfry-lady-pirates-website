CREATE TABLE IF NOT EXISTS lp_feed (
  season text PRIMARY KEY,
  payload jsonb NOT NULL,
  token uuid,
  next_at timestamptz NOT NULL DEFAULT now(),
  paused boolean NOT NULL DEFAULT false,
  last_attempt timestamptz,
  issue text
);
CREATE TABLE IF NOT EXISTS lp_content (
  season text PRIMARY KEY REFERENCES lp_feed(season),
  revision integer NOT NULL DEFAULT 0,
  content jsonb NOT NULL DEFAULT '{"games":{},"players":{},"stories":[],"announcement":"","coach":"Bobby Varney"}'
);
CREATE TABLE IF NOT EXISTS lp_revisions (
  season text NOT NULL REFERENCES lp_content(season),
  revision integer NOT NULL,
  saved_at timestamptz NOT NULL DEFAULT now(),
  editor text NOT NULL,
  note text NOT NULL,
  content jsonb NOT NULL,
  PRIMARY KEY(season,revision)
);
CREATE TABLE IF NOT EXISTS lp_sessions (
  digest text PRIMARY KEY, expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS lp_media (
  id uuid PRIMARY KEY,
  image bytea NOT NULL CHECK(octet_length(image)<1500000),
  uploaded_at timestamptz NOT NULL DEFAULT now()
);
