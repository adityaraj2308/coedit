-- Additive upgrade: no existing documents or accounts are removed.
ALTER TABLE documents ADD COLUMN deleted_at timestamptz;
CREATE INDEX documents_trash_owner ON documents(owner_id,deleted_at) WHERE deleted_at IS NOT NULL;
ALTER TABLE users ADD COLUMN deleted_at timestamptz;
