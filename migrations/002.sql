CREATE TABLE chats (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant text, ndr text, contact text NOT NULL, state text NOT NULL,
 context text NOT NULL, due timestamptz, reminded boolean NOT NULL DEFAULT false,
 created timestamptz NOT NULL DEFAULT now(), updated timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant,ndr), FOREIGN KEY(tenant,ndr) REFERENCES failures
);
CREATE INDEX chats_due ON chats(due) WHERE due IS NOT NULL;
CREATE INDEX chats_contact ON chats(tenant,contact);
CREATE TABLE messages (
 seq bigserial PRIMARY KEY, chat uuid REFERENCES chats NOT NULL,
 sender text NOT NULL, body text NOT NULL, at timestamptz DEFAULT now()
);
CREATE INDEX messages_chat ON messages(chat,seq);
CREATE TABLE suppressed (
 tenant text REFERENCES tenants, contact text, at timestamptz DEFAULT now(),
 PRIMARY KEY(tenant,contact)
);
