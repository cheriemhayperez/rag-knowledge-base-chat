/**
 * Auth0 Post-Login Action — KnowledgeBaseChat
 *
 * Adds identity claims to the API access token and checks whether
 * the user may continue (active membership, pending invitation, or
 * eligible to create a business). Does not grant the owner role.
 *
 * Required Auth0 Action Secrets:
 * - MEMBERSHIP_CHECK_URL
 * - ACTION_SECRET (must match backend AUTH0_ACTION_SECRET)
 *
 * Claim namespace: https://knowledgebasechat-api
 *
 * Must match AUTH0_AUDIENCE and AUTH0_CLAIM_NAMESPACE.
 */

const CLAIM_NAMESPACE = "https://knowledgebasechat-api";

exports.onExecutePostLogin = async (event, api) => {
  // Add identity claims.
  const email =
    typeof event.user.email === "string"
      ? event.user.email.trim()
      : "";

  if (email) {
    api.accessToken.setCustomClaim(
      `${CLAIM_NAMESPACE}/email`,
      email
    );
  }

  api.accessToken.setCustomClaim(
    `${CLAIM_NAMESPACE}/email_verified`,
    event.user.email_verified === true
  );

  const connectionName =
    typeof event.connection?.name === "string"
      ? event.connection.name.trim()
      : "";

  if (connectionName) {
    api.accessToken.setCustomClaim(
      `${CLAIM_NAMESPACE}/connection`,
      connectionName
    );
  }

  // Check membership.
  const url = event.secrets.MEMBERSHIP_CHECK_URL;
  const secret = event.secrets.ACTION_SECRET;

  if (!url || !secret) {
    api.access.deny("Access check is not configured.");
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Action-Secret": secret,
      },
      body: JSON.stringify({
        sub: event.user.user_id,
        email: email || undefined,
      }),
      signal: controller.signal,
    });

    if (response.status === 200) {
      let body;

      try {
        body = await response.json();
      } catch {
        api.access.deny("Unable to verify access.");
        return;
      }

      if (body?.allow === true) {
        return;
      }

      api.access.deny("Access denied.");
      return;
    }

    if (response.status === 403) {
      api.access.deny(
        "You do not have access to this application. Your membership may be inactive or revoked."
      );
      return;
    }

    api.access.deny("Unable to verify access. Try again later.");
  } catch {
    api.access.deny("Unable to verify access. Try again later.");
  } finally {
    clearTimeout(timeout);
  }
};