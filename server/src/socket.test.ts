import { describe, expect, it } from "vitest";

import { sendAck } from "./socket";

describe("sendAck", () => {
  it("sends acknowledgement payloads only when a callback was provided", () => {
    const payloads: unknown[] = [];

    sendAck(payload => payloads.push(payload), { ok: true });

    expect(payloads).toEqual([{ ok: true }]);
    expect(() => sendAck(undefined, { ok: false })).not.toThrow();
  });
});
