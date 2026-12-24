ALTER TABLE tenants ADD COLUMN evaluation boolean NOT NULL DEFAULT false,
 ADD COLUMN touched timestamptz NOT NULL DEFAULT now(),
 ADD COLUMN archived boolean NOT NULL DEFAULT false;
ALTER TABLE chats ADD COLUMN access_id uuid NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX chat_access ON chats(access_id);

CREATE TABLE eval_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), chat uuid NOT NULL UNIQUE REFERENCES chats ON DELETE CASCADE,
 expires timestamptz NOT NULL DEFAULT now()+interval '24 hours'
);
CREATE TABLE desk_sessions (
 id uuid PRIMARY KEY, expires timestamptz NOT NULL, touched timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE security_events (
 at timestamptz NOT NULL DEFAULT now(), actor text NOT NULL, event text NOT NULL
);
CREATE INDEX event_age ON security_events(at);
CREATE TABLE request_limits (
 bucket text PRIMARY KEY, used int NOT NULL, expires timestamptz NOT NULL
);
CREATE INDEX limit_age ON request_limits(expires);
CREATE TABLE rotation_state(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), marker text NOT NULL);

-- Permit a single transactional change of tenant identifiers during offline rekey.
DO $$
DECLARE fk record;
BEGIN
 FOR fk IN SELECT conrelid::regclass AS relation,conname FROM pg_constraint
 WHERE contype='f' AND conrelid IN ('shipments'::regclass,'failures'::regclass,
 'operations'::regclass,'timeline'::regclass,'chats'::regclass,'suppressed'::regclass,'brand_rules'::regclass)
 LOOP
 EXECUTE format('ALTER TABLE %s ALTER CONSTRAINT %I DEFERRABLE INITIALLY IMMEDIATE',fk.relation,fk.conname);
 END LOOP;
END $$;
ALTER TABLE desk_sessions ADD COLUMN account text NOT NULL DEFAULT 'admin';
CREATE TABLE tms_slots(id text PRIMARY KEY,next_call timestamptz NOT NULL);
