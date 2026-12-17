CREATE TABLE IF NOT EXISTS books (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  author TEXT,
  category TEXT NOT NULL CHECK (
    category IN ('telangana', 'history', 'spiritual', 'exams', 'gk')
  ),
  available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS books_category_idx ON books (category);
CREATE INDEX IF NOT EXISTS books_title_search_idx ON books (lower(title));

CREATE TABLE IF NOT EXISTS members (
  id BIGSERIAL PRIMARY KEY,
  full_name TEXT NOT NULL CHECK (length(trim(full_name)) BETWEEN 2 AND 100),
  mobile CHAR(10) NOT NULL CHECK (mobile ~ '^[0-9]{10}$'),
  village TEXT NOT NULL CHECK (length(trim(village)) BETWEEN 2 AND 100),
  occupation TEXT NOT NULL CHECK (
    occupation IN ('Student', 'Job Aspirant', 'Employee', 'Other')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS members_created_at_idx ON members (created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS members_mobile_unique_idx ON members (mobile);

-- Add real books with INSERT statements after creating the schema.
-- Example:
-- INSERT INTO books (title, author, category)
-- VALUES ('Example book', 'Author name', 'history');

CREATE TABLE IF NOT EXISTS staff_accounts (
  id BIGSERIAL PRIMARY KEY,
  username TEXT NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9][a-z0-9._-]{2,39}$'),
  password_hash TEXT NOT NULL,
  is_owner BOOLEAN NOT NULL DEFAULT FALSE,
  revoked_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS book_audit_log (
  id BIGSERIAL PRIMARY KEY,
  book_id BIGINT NOT NULL,
  staff_id BIGINT NOT NULL REFERENCES staff_accounts(id),
  action TEXT NOT NULL CHECK (action IN ('created', 'edited')),
  before_book JSONB,
  after_book JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
