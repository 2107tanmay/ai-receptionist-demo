import { describe, expect, it } from "vitest";
import { webhookAuthorized } from "./webhook-auth";

describe("webhookAuthorized", () => {
  // The bug this exists to prevent: no secret configured meant no check at all,
  // so anyone who found the URL could write calls into the dashboard.
  it("rejects every request when no secret is configured", () => {
    expect(webhookAuthorized(undefined, null)).toBe(false);
    expect(webhookAuthorized(undefined, "anything")).toBe(false);
    expect(webhookAuthorized("", "anything")).toBe(false);
  });

  it("rejects a missing or wrong header when a secret is configured", () => {
    expect(webhookAuthorized("s3cret", null)).toBe(false);
    expect(webhookAuthorized("s3cret", "")).toBe(false);
    expect(webhookAuthorized("s3cret", "wrong")).toBe(false);
  });

  it("rejects a prefix or an extension of the secret", () => {
    expect(webhookAuthorized("s3cret", "s3cre")).toBe(false);
    expect(webhookAuthorized("s3cret", "s3crets")).toBe(false);
  });

  it("accepts only an exact match", () => {
    expect(webhookAuthorized("s3cret", "s3cret")).toBe(true);
  });

  it("handles multi-byte secrets without throwing", () => {
    expect(webhookAuthorized("sécret", "sécret")).toBe(true);
    expect(webhookAuthorized("sécret", "secret")).toBe(false);
  });
});
