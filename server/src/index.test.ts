import { AddressInfo } from "net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { io as createClient } from "socket.io-client";
import type { Socket } from "socket.io-client";

import { io, server } from "./index";
import type { GameState } from "./game/types";

type AckResponse = {
  ok: boolean;
  roomCode?: string;
  you?: string;
  players?: string[];
  state?: GameState | null;
  error?: string;
};

function connectClient(port: number): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = createClient(`http://localhost:${port}`, {
      transports: ["websocket"],
      forceNew: true,
    });
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", reject);
  });
}

function emitAck(
  socket: Socket,
  event: string,
  ...args: unknown[]
): Promise<AckResponse> {
  return new Promise(resolve => {
    socket.emit(event, ...args, (response: AckResponse) => resolve(response));
  });
}

function nextStateUpdate(socket: Socket): Promise<{ state: GameState }> {
  return new Promise(resolve => {
    socket.once("state:update", resolve);
  });
}

function expectHiddenTiles(tiles: readonly { high: number; low: number }[]) {
  expect(tiles.length).toBeGreaterThan(0);
  expect(tiles.every(tile => tile.high === -1 && tile.low === -1)).toBe(true);
}

describe("socket state visibility", () => {
  let port: number;

  beforeAll(async () => {
    await new Promise<void>(resolve => {
      server.listen(0, () => {
        port = (server.address() as AddressInfo).port;
        resolve();
      });
    });
  });

  afterAll(async () => {
    io.close();
    await new Promise<void>(resolve => server.close(() => resolve()));
  });

  it("emits redacted state updates and join acknowledgements", async () => {
    const host = await connectClient(port);
    const guest = await connectClient(port);

    try {
      const createResp = await emitAck(host, "room:create", {});
      expect(createResp.ok).toBe(true);
      expect(createResp.roomCode).toBeDefined();

      const joinResp = await emitAck(guest, "room:join", createResp.roomCode);
      expect(joinResp.ok).toBe(true);

      const hostUpdatePromise = nextStateUpdate(host);
      const guestUpdatePromise = nextStateUpdate(guest);
      const startResp = await emitAck(host, "game:start", createResp.roomCode);
      expect(startResp.ok).toBe(true);

      const hostUpdate = await hostUpdatePromise;
      const guestUpdate = await guestUpdatePromise;
      const hostId = host.id!;
      const guestId = guest.id!;

      expect(hostUpdate.state.players[hostId].hand.length).toBeGreaterThan(0);
      expect(hostUpdate.state.players[hostId].hand).not.toEqual(
        hostUpdate.state.players[guestId].hand
      );
      expectHiddenTiles(hostUpdate.state.players[guestId].hand);
      expectHiddenTiles(hostUpdate.state.boneyard);
      expectHiddenTiles(hostUpdate.state.deadTiles);

      expect(guestUpdate.state.players[guestId].hand.length).toBeGreaterThan(0);
      expect(guestUpdate.state.players[guestId].hand).not.toEqual(
        guestUpdate.state.players[hostId].hand
      );
      expectHiddenTiles(guestUpdate.state.players[hostId].hand);
      expectHiddenTiles(guestUpdate.state.boneyard);
      expectHiddenTiles(guestUpdate.state.deadTiles);

      const rejoinResp = await emitAck(host, "room:join", createResp.roomCode);
      expect(rejoinResp.ok).toBe(true);
      expect(rejoinResp.state).not.toBeNull();
      expectHiddenTiles(rejoinResp.state!.players[guestId].hand);
      expectHiddenTiles(rejoinResp.state!.boneyard);
      expectHiddenTiles(rejoinResp.state!.deadTiles);
    } finally {
      host.disconnect();
      guest.disconnect();
    }
  });
});
