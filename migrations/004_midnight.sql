-- The group moved its bedtime limit from 11:30 PM to midnight.

-- A reason is now required only after 12:00. Earlier nights keep the reason they were saved with,
-- and code still deployed with the 11:30 rule can keep writing while the new build goes live.
ALTER TABLE entries DROP CONSTRAINT entries_check1;
ALTER TABLE entries ADD CONSTRAINT entries_late_reason CHECK (sleep_min <= 0 OR late_category IS NOT NULL);

-- New rows start at midnight. Goals that members already chose are theirs and stay.
ALTER TABLE members ALTER COLUMN target_sleep SET DEFAULT 0;
