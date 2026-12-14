import {
  setInvitationEmailClientForTests,
  type InvitationEmailClient,
  type InvitationEmailSendInput,
} from "../../src/services/invitationEmail.js";

export type InvitationEmailMockCall = {
  payload: InvitationEmailSendInput;
  idempotencyKey: string;
};

export type InvitationEmailMock = {
  calls: InvitationEmailMockCall[];
  failNext: boolean;
  failMessage: string;
  /** Map idempotencyKey → provider email id (simulates Resend idempotent replay). */
  idempotentIds: Map<string, string>;
  reset(): void;
  install(): void;
};

export function createInvitationEmailMock(): InvitationEmailMock {
  const state: InvitationEmailMock = {
    calls: [],
    failNext: false,
    failMessage: "Resend provider failure",
    idempotentIds: new Map(),
    reset() {
      this.calls = [];
      this.failNext = false;
      this.failMessage = "Resend provider failure";
      this.idempotentIds = new Map();
    },
    install() {
      const self = this;
      const client: InvitationEmailClient = {
        async send(payload, options) {
          self.calls.push({
            payload: { ...payload },
            idempotencyKey: options.idempotencyKey,
          });
          if (self.failNext) {
            self.failNext = false;
            throw new Error(self.failMessage);
          }
          const existing = self.idempotentIds.get(options.idempotencyKey);
          if (existing) {
            return { id: existing };
          }
          const id = `mock_email_${self.calls.length}_${Date.now()}`;
          self.idempotentIds.set(options.idempotencyKey, id);
          return { id };
        },
      };
      setInvitationEmailClientForTests(client);
    },
  };
  return state;
}

/** Shared mock used by the auto Playwright fixture. */
export const invitationEmailMock = createInvitationEmailMock();
