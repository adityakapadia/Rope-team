-- A word to the team before a late night. `day` is the morning that follows, as in entries.
CREATE TABLE late_notes (
  member_id integer NOT NULL REFERENCES members(id),
  day       date NOT NULL,
  category  text NOT NULL CHECK (category IN ('work','travel','family','health','phone','other','private')),
  words     text CHECK (length(words) <= 200),
  PRIMARY KEY (member_id, day)
);
