-- CampusGigs PostgreSQL schema
-- Run once against your Neon database: psql $DATABASE_URL -f db/schema.sql
-- Or use: node db/migrate.js

CREATE TABLE IF NOT EXISTS users (
  id          SERIAL PRIMARY KEY,
  name        TEXT        NOT NULL,
  email       TEXT        NOT NULL UNIQUE,
  password_hash TEXT      NOT NULL,
  role        TEXT        NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  status      TEXT        NOT NULL DEFAULT 'active'  CHECK (status IN ('active', 'suspended')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS categories (
  id    SERIAL PRIMARY KEY,
  name  TEXT NOT NULL UNIQUE,
  icon  TEXT NOT NULL DEFAULT 'fa-tag'
);

CREATE TABLE IF NOT EXISTS gigs (
  id          SERIAL PRIMARY KEY,
  poster_id   INT         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id INT         NOT NULL REFERENCES categories(id),
  title       TEXT        NOT NULL,
  description TEXT        NOT NULL,
  pay_amount  NUMERIC(10,2) NOT NULL CHECK (pay_amount > 0),
  location    TEXT        NOT NULL,
  deadline    DATE        NOT NULL,
  status      TEXT        NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'completed', 'flagged')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS applications (
  id           SERIAL PRIMARY KEY,
  gig_id       INT  NOT NULL REFERENCES gigs(id) ON DELETE CASCADE,
  applicant_id INT  NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bid_message  TEXT NOT NULL,
  contact_info TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (gig_id, applicant_id)
);

CREATE TABLE IF NOT EXISTS logs (
  id         SERIAL PRIMARY KEY,
  user_id    INT         REFERENCES users(id) ON DELETE SET NULL,
  action     TEXT        NOT NULL,
  details    TEXT        NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_gigs_poster      ON gigs(poster_id);
CREATE INDEX IF NOT EXISTS idx_gigs_status      ON gigs(status);
CREATE INDEX IF NOT EXISTS idx_gigs_category    ON gigs(category_id);
CREATE INDEX IF NOT EXISTS idx_apps_gig         ON applications(gig_id);
CREATE INDEX IF NOT EXISTS idx_apps_applicant   ON applications(applicant_id);
CREATE INDEX IF NOT EXISTS idx_logs_created     ON logs(created_at DESC);
