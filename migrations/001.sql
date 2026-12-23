CREATE TABLE tenants (
 id text PRIMARY KEY, credential text NOT NULL,
 next_call timestamptz NOT NULL DEFAULT now(), page int NOT NULL DEFAULT 1,
 last_scan timestamptz, wake_at timestamptz
);
CREATE TABLE shipments (
 tenant text REFERENCES tenants, awb text, brand text NOT NULL,
 PRIMARY KEY (tenant,awb)
);
CREATE TABLE failures (
 tenant text, ndr text, awb text NOT NULL, reason text NOT NULL,
 attempted timestamptz NOT NULL, payload text NOT NULL,
 PRIMARY KEY(tenant,ndr), FOREIGN KEY(tenant,awb) REFERENCES shipments
);
CREATE INDEX failures_by_time ON failures(tenant,attempted DESC);
CREATE TABLE operations (
 tenant text, ndr text, kind text, id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
 payload text NOT NULL, state text NOT NULL DEFAULT 'pending',
 attempts int NOT NULL DEFAULT 0, updated timestamptz DEFAULT now(),
 PRIMARY KEY(tenant,ndr,kind), FOREIGN KEY(tenant,ndr) REFERENCES failures
);
CREATE TABLE timeline (
 seq bigserial PRIMARY KEY, tenant text, ndr text, event text NOT NULL,
 at timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(tenant,ndr) REFERENCES failures
);
CREATE INDEX timeline_lookup ON timeline(tenant,ndr,seq);
