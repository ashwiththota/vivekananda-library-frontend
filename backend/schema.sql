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
