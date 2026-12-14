CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth0_sub text NOT NULL UNIQUE,
  email text,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'disabled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE business_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES businesses (id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'admin', 'member')),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, business_id)
);

CREATE INDEX idx_business_memberships_user_id
  ON business_memberships (user_id);
CREATE INDEX idx_business_memberships_business_id
  ON business_memberships (business_id);
CREATE INDEX idx_business_memberships_business_active
  ON business_memberships (business_id)
  WHERE status = 'active';

CREATE TABLE invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses (id) ON DELETE CASCADE,
  email text NOT NULL,
  email_normalized text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'member')),
  invited_by_user_id uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  token_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'expired', 'revoked')),
  accepted_user_id uuid REFERENCES users (id) ON DELETE SET NULL,
  accepted_at timestamptz,
  accepted_auth0_sub text,
  last_email_error text,
  email_last_sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uq_invitations_pending_business_email
  ON invitations (business_id, email_normalized)
  WHERE status = 'pending';

CREATE INDEX idx_invitations_business_status
  ON invitations (business_id, status);
CREATE INDEX idx_invitations_token_hash
  ON invitations (token_hash);
CREATE INDEX idx_invitations_pending_expires
  ON invitations (expires_at)
  WHERE status = 'pending';
