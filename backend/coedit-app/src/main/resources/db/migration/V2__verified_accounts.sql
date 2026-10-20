-- Nondestructive: existing users and all documents/workspaces remain.
-- Historical accounts must verify email; legacy JWTs lack session_version and are rejected.
ALTER TABLE users ADD COLUMN email_verified boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN session_version bigint NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN verification_sent_at timestamptz;
ALTER TABLE users ADD COLUMN reset_sent_at timestamptz;
CREATE TABLE account_tokens (
 token_hash char(64) PRIMARY KEY,
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 purpose text NOT NULL CHECK(purpose IN ('verify','reset')),
 expires_at timestamptz NOT NULL,
 UNIQUE(user_id,purpose)
);
CREATE INDEX account_tokens_expiry ON account_tokens(expires_at);
