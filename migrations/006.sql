CREATE TABLE relay_jobs (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 cleaned_at timestamptz, last_success timestamptz,
 replay_scores jsonb
);
INSERT INTO relay_jobs(singleton) VALUES(true);
ALTER TABLE relay_jobs ENABLE ROW LEVEL SECURITY;
