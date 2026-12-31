-- Days a member has set aside for exams. For that member such a day does not exist:
-- no count, chart, streak or camp includes it. An entry may still be saved; it is shown, never counted.
CREATE TABLE exam_days (
  member_id integer NOT NULL REFERENCES members(id),
  day       date NOT NULL,   -- the morning, as in entries
  marked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (member_id, day)
);
