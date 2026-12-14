-- One membership row per user (active or revoked).
CREATE UNIQUE INDEX IF NOT EXISTS uq_business_memberships_one_user
  ON business_memberships (user_id);
