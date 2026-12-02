CREATE TABLE people (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT UNIQUE COLLATE NOCASE,
  lang TEXT NOT NULL DEFAULT 'pt',
  photo TEXT,
  size_top TEXT, size_bottom TEXT, size_shoes TEXT,
  likes TEXT, dislikes TEXT, allergies TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE exclusion_groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  label TEXT NOT NULL
);

CREATE TABLE exclusion_members (
  group_id INTEGER NOT NULL REFERENCES exclusion_groups(id) ON DELETE CASCADE,
  person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  PRIMARY KEY (group_id, person_id)
);

CREATE TABLE editions (
  year INTEGER PRIMARY KEY,
  event_date TEXT NOT NULL,
  budget INTEGER NOT NULL DEFAULT 30,
  reveal_at TEXT NOT NULL,
  revealed_manual INTEGER NOT NULL DEFAULT 0,
  drawn_at TEXT
);

CREATE TABLE assignments (
  year INTEGER NOT NULL REFERENCES editions(year) ON DELETE CASCADE,
  giver_id INTEGER NOT NULL REFERENCES people(id),
  receiver_id INTEGER NOT NULL REFERENCES people(id),
  seen_at TEXT,
  PRIMARY KEY (year, giver_id),
  UNIQUE (year, receiver_id)
);

CREATE TABLE wishes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year INTEGER NOT NULL,
  person_id INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  url TEXT,
  price REAL NOT NULL,
  notes TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX wishes_person ON wishes(year, person_id);

CREATE TABLE questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year INTEGER NOT NULL,
  giver_id INTEGER NOT NULL REFERENCES people(id),
  receiver_id INTEGER NOT NULL REFERENCES people(id),
  question TEXT NOT NULL,
  answer TEXT,
  asked_at TEXT DEFAULT CURRENT_TIMESTAMP,
  answered_at TEXT
);

CREATE TABLE reminders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year INTEGER NOT NULL,
  person_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  sent_at TEXT DEFAULT CURRENT_TIMESTAMP
);
