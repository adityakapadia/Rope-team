-- Each member lives by their own clock: a day starts and ends at midnight where they are.
ALTER TABLE members ADD COLUMN tz text NOT NULL DEFAULT 'Asia/Kolkata';
-- The group decided on 11:30 PM.
ALTER TABLE members ALTER COLUMN target_sleep SET DEFAULT -30;
-- Real minutes in bed. Differs from wake_min - sleep_min only on a night when the clocks change.
ALTER TABLE entries ADD COLUMN slept_min smallint;
UPDATE entries SET slept_min = wake_min - sleep_min;
ALTER TABLE entries ALTER COLUMN slept_min SET NOT NULL;
