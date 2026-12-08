-- ownership = ownership coin with a treasury (NAV); dao = tracked for decision markets only
ALTER TABLE projects ADD COLUMN kind TEXT NOT NULL DEFAULT 'ownership';
-- active | wound_down (liquidated or wound down, kept for history)
ALTER TABLE projects ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
