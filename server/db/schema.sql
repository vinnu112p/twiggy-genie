CREATE TABLE IF NOT EXISTS restaurants (
  id text PRIMARY KEY,
  name text NOT NULL,
  city text NOT NULL,
  cuisine text NOT NULL,
  lat float8 NOT NULL,
  lng float8 NOT NULL,
  rating float8 NOT NULL,
  open_hours text NOT NULL,
  is_open boolean NOT NULL,
  price_band integer NOT NULL
);

CREATE TABLE IF NOT EXISTS dishes (
  id text PRIMARY KEY,
  restaurant_id text NOT NULL REFERENCES restaurants(id),
  name text NOT NULL,
  veg_type text NOT NULL CHECK (veg_type IN ('veg','egg','nonveg')),
  jain_friendly boolean NOT NULL,
  spice_level integer NOT NULL CHECK (spice_level BETWEEN 0 AND 5),
  allergens text[] NOT NULL,
  price integer NOT NULL CHECK (price > 0),
  prep_minutes integer NOT NULL,
  rating float8 NOT NULL
);
CREATE INDEX IF NOT EXISTS menu_idx ON dishes(restaurant_id);

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY,
  email text UNIQUE,
  password_hash text,
  profile jsonb NOT NULL,
  CHECK ((email IS NULL) = (password_hash IS NULL))
);

CREATE TABLE IF NOT EXISTS sessions (
  digest text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS carts (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  version integer NOT NULL DEFAULT 0,
  quantities jsonb NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS conversations (
  session_digest text PRIMARY KEY REFERENCES sessions(digest) ON DELETE CASCADE,
  state jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS previews (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  version integer NOT NULL,
  snapshot jsonb NOT NULL,
  expires_ms float8 NOT NULL,
  challenge uuid,
  consumed boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  preview_id uuid NOT NULL UNIQUE REFERENCES previews(id),
  snapshot jsonb NOT NULL,
  placed_ms float8 NOT NULL,
  cancelled boolean NOT NULL DEFAULT false
);
