import { describe, expect, it } from "vitest";
import { sendAck } from "./socketAck";

describe("sendAck", () => {
  it("does not throw when the client omitted an acknowledgement callback", () => {
    expect(() => sendAck(undefined, { ok: true })).not.toThrow();
  });

  it("sends the payload when an acknowledgement callback is provided", () => {
    let received: unknown;

    sendAck((payload) => {
      received = payload;
    }, { ok: false, error: "failed" });

    expect(received).toEqual({ ok: false, error: "failed" });
  });
});
