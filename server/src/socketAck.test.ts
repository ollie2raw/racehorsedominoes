import { describe, expect, it } from "vitest";
import { sendAck } from "./socketAck";

describe("sendAck", () => {
  it("does not throw when the client omitted an acknowledgement callback", () => {
    expect(() => sendAck(undefined, { ok: true })).not.toThrow();
  });

  it("sends the acknowledgement when a callback is provided", () => {
    let payload: unknown;

    sendAck((value) => {
      payload = value;
    }, { ok: false, error: "boom" });

    expect(payload).toEqual({ ok: false, error: "boom" });
  });
});
