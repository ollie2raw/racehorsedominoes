import { describe, expect, it, vi } from "vitest";
import { sendAck } from "./socketAck";

describe("sendAck", () => {
  it("does nothing when an acknowledgement callback is omitted", () => {
    expect(() => sendAck(undefined, { ok: true })).not.toThrow();
  });

  it("passes the payload to an acknowledgement callback when provided", () => {
    const cb = vi.fn();

    sendAck(cb, { ok: true });

    expect(cb).toHaveBeenCalledWith({ ok: true });
  });
});
