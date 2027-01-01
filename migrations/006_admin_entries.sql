-- An admin can fill or correct any member's day. The team sees which entries those are,
-- and what was there before is kept, so a mistake can be undone.
ALTER TABLE entries ADD COLUMN admin_id integer REFERENCES members(id);

CREATE TABLE entry_edits (
  member_id integer NOT NULL REFERENCES members(id),
  day       date NOT NULL,
  admin_id  integer NOT NULL REFERENCES members(id),
  at        timestamptz NOT NULL DEFAULT now(),
  before    jsonb,  -- NULL: the admin made the entry
  PRIMARY KEY (member_id, day, at)
);
