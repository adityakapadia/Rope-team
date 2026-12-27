CREATE TABLE members (
  id               integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name             text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  username         text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9._-]{3,30}$'),
  password_hash    text,                      -- NULL until the invite is accepted
  role             text NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin')),
  active           boolean NOT NULL DEFAULT true,
  sandhya_required boolean NOT NULL DEFAULT true,
  -- Minutes from midnight of the wake-up day; before midnight is negative (22:30 = -90).
  target_sleep     smallint NOT NULL DEFAULT -90 CHECK (target_sleep BETWEEN -300 AND 120),
  target_wake      smallint NOT NULL DEFAULT 390 CHECK (target_wake BETWEEN 180 AND 600),
  joined_on        date,                      -- India date of the first password
  failed_logins    smallint NOT NULL DEFAULT 0,
  locked_until     timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);

-- Days while a member was deactivated: from_day counts as away, to_day (the return) does not.
-- The group's results skip these days, so leaving or returning never changes a month already decided.
CREATE TABLE member_away (
  member_id integer NOT NULL REFERENCES members(id),
  from_day  date NOT NULL,
  to_day    date
);
CREATE UNIQUE INDEX member_away_open ON member_away(member_id) WHERE to_day IS NULL;

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  member_id  integer NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_member ON sessions(member_id);

CREATE TABLE invites (
  token_hash text PRIMARY KEY,
  member_id  integer NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz
);

-- One row per member per wake-up day (India time).
CREATE TABLE entries (
  member_id        integer NOT NULL REFERENCES members(id),
  day              date NOT NULL,
  sleep_min        smallint NOT NULL CHECK (sleep_min BETWEEN -360 AND 719),
  wake_min         smallint NOT NULL CHECK (wake_min BETWEEN 0 AND 1079),
  sandhya_min      smallint CHECK (sandhya_min BETWEEN 0 AND 1439),  -- NULL = not done
  late_category    text CHECK (late_category IN ('work','travel','family','health','phone','other','private')),
  late_text        text CHECK (length(late_text) <= 200),
  -- Snapshot of the rules that applied, so changing a target never rewrites history.
  target_sleep     smallint NOT NULL,
  target_wake      smallint NOT NULL,
  sandhya_required boolean NOT NULL,
  -- An optional Sandhya is stored but never counts for or against the day.
  goals_total      smallint NOT NULL GENERATED ALWAYS AS (CASE WHEN sandhya_required THEN 3 ELSE 2 END) STORED,
  goals_met        smallint NOT NULL GENERATED ALWAYS AS (
    (sleep_min <= target_sleep)::int + (wake_min <= target_wake)::int
    + (sandhya_required AND sandhya_min IS NOT NULL)::int
  ) STORED,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (member_id, day),
  CHECK (sleep_min < wake_min),
  CHECK ((sleep_min > -30) = (late_category IS NOT NULL)),
  CHECK (sandhya_min IS NULL OR sandhya_min >= wake_min)
);
CREATE INDEX entries_day ON entries(day);

-- One "शाबाश" per person per entry.
CREATE TABLE cheers (
  from_id integer NOT NULL REFERENCES members(id),
  to_id   integer NOT NULL,
  day     date NOT NULL,
  PRIMARY KEY (to_id, day, from_id),
  FOREIGN KEY (to_id, day) REFERENCES entries(member_id, day) ON DELETE CASCADE,
  CHECK (from_id <> to_id)
);
