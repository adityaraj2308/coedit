ALTER TABLE documents
  ADD COLUMN title_alignment text NOT NULL DEFAULT 'left'
    CHECK (title_alignment IN ('left', 'center', 'right')),
  ADD COLUMN title_alignment_version bigint NOT NULL DEFAULT 0;
