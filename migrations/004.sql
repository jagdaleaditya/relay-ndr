CREATE TABLE brand_rules (
 tenant text REFERENCES tenants, brand text, policy jsonb NOT NULL,
 PRIMARY KEY(tenant,brand)
);
CREATE TABLE ai_calls (
 id bigserial PRIMARY KEY, provider text NOT NULL, purpose text NOT NULL,
 at timestamptz NOT NULL DEFAULT now(), status text NOT NULL DEFAULT 'reserved',
 latency integer, tokens integer
);
CREATE INDEX ai_window ON ai_calls(provider,at);
