CREATE TABLE invitation_redeem_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invitation_id uuid NOT NULL REFERENCES invitations (id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_invitation_redeem_sessions_invitation_id
  ON invitation_redeem_sessions (invitation_id);

CREATE INDEX idx_invitation_redeem_sessions_active_expires
  ON invitation_redeem_sessions (expires_at)
  WHERE consumed_at IS NULL AND revoked_at IS NULL;
