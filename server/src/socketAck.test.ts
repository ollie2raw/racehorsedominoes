import { describe, expect, it, vi } from "vitest";

import { sendAck } from "./socketAck";

describe("sendAck", () => {
  it("does not throw when a client omits the acknowledgement callback", () => {
    expect(() => sendAck(undefined, { ok: true })).not.toThrow();
  });

  it("calls the acknowledgement callback when one is provided", () => {
    const ack = vi.fn();

    sendAck(ack, { ok: true });

    expect(ack).toHaveBeenCalledWith({ ok: true });
  });
});
