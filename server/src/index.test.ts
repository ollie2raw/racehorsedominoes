import { AddressInfo } from "net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { io as createClient, Socket as ClientSocket } from "socket.io-client";
import { io, server } from "./index";

function connectClient(port: number): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const socket = createClient(`http://localhost:${port}`, {
      forceNew: true,
      reconnection: false,
      transports: ["websocket"],
    });

    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", reject);
  });
}

function emitAck<T>(socket: ClientSocket, event: string, ...args: unknown[]): Promise<T> {
  return new Promise(resolve => {
    socket.emit(event, ...args, resolve);
  });
}

function once<T>(socket: ClientSocket, event: string): Promise<T> {
  return new Promise(resolve => {
    socket.once(event, resolve);
  });
}

function expectHiddenTiles(tiles: readonly { high: number; low: number }[]) {
  expect(tiles.length).toBeGreaterThan(0);
  expect(tiles.every(tile => tile.high === -1 && tile.low === -1)).toBe(true);
}

function expectVisibleTiles(tiles: readonly { high: number; low: number }[]) {
  expect(tiles.length).toBeGreaterThan(0);
  expect(tiles.every(tile => tile.high >= 0 && tile.low >= 0)).toBe(true);
}

describe("socket state visibility", () => {
  let port: number;
  const sockets: ClientSocket[] = [];

  beforeAll(async () => {
    await new Promise<void>(resolve => {
      server.listen(0, () => {
        port = (server.address() as AddressInfo).port;
        resolve();
      });
    });
  });

  afterAll(async () => {
    sockets.forEach(socket => socket.disconnect());
    await new Promise<void>(resolve => io.close(() => resolve()));
    if (server.listening) {
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });

  it("redacts hidden state in state:update broadcasts and room:join acknowledgements", async () => {
    const host = await connectClient(port);
    const guest = await connectClient(port);
    sockets.push(host, guest);

    const createAck = await emitAck<{ ok: true; roomCode: string; you: string }>(host, "room:create", {});
    expect(createAck.ok).toBe(true);

    const joinAck = await emitAck<{ ok: true; you: string }>(guest, "room:join", createAck.roomCode);
    expect(joinAck.ok).toBe(true);

    const hostUpdate = once<any>(host, "state:update");
    const guestUpdate = once<any>(guest, "state:update");
    const startAck = await emitAck<{ ok: boolean }>(host, "game:start", createAck.roomCode);
    expect(startAck.ok).toBe(true);

    const [hostPayload, guestPayload] = await Promise.all([hostUpdate, guestUpdate]);

    expectVisibleTiles(hostPayload.state.players[createAck.you].hand);
    expectHiddenTiles(hostPayload.state.players[joinAck.you].hand);
    expectHiddenTiles(hostPayload.state.boneyard);
    expectHiddenTiles(hostPayload.state.deadTiles);

    expectVisibleTiles(guestPayload.state.players[joinAck.you].hand);
    expectHiddenTiles(guestPayload.state.players[createAck.you].hand);
    expectHiddenTiles(guestPayload.state.boneyard);
    expectHiddenTiles(guestPayload.state.deadTiles);

    const rejoinAck = await emitAck<any>(host, "room:join", createAck.roomCode);
    expect(rejoinAck.ok).toBe(true);
    expectVisibleTiles(rejoinAck.state.players[createAck.you].hand);
    expectHiddenTiles(rejoinAck.state.players[joinAck.you].hand);
    expectHiddenTiles(rejoinAck.state.boneyard);
    expectHiddenTiles(rejoinAck.state.deadTiles);
  });
});
