ALTER TABLE chats ADD COLUMN owner uuid, ADD COLUMN lease_until timestamptz;
CREATE INDEX chats_by_update ON chats(tenant,updated DESC);
CREATE INDEX failures_by_awb ON failures(tenant,awb);
