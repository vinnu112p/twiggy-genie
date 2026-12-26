ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS mobile text;
CREATE UNIQUE INDEX IF NOT EXISTS users_mobile_idx ON users(mobile) WHERE mobile IS NOT NULL;
CREATE INDEX IF NOT EXISTS orders_recent_idx ON orders(user_id,placed_ms DESC);
CREATE INDEX IF NOT EXISTS sessions_owner_idx ON sessions(user_id);
CREATE INDEX IF NOT EXISTS previews_owner_idx ON previews(user_id);

CREATE TABLE IF NOT EXISTS mcp_connections (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  digest text UNIQUE NOT NULL,
  label text NOT NULL,
  client_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '24 hours',
  last_used timestamptz
);
CREATE INDEX IF NOT EXISTS connections_owner_idx ON mcp_connections(user_id,expires_at);

CREATE TABLE IF NOT EXISTS welcome_emails (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  attempts int NOT NULL DEFAULT 0,
  due_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed'))
);
CREATE INDEX IF NOT EXISTS welcome_due_idx ON welcome_emails(due_at) WHERE status='pending';
