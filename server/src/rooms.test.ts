import { describe, expect, it } from "vitest";

import {
  createRoom,
  getRoom,
  getVisibleGameState,
  joinRoom,
  nextHand,
  startGame,
} from "./rooms";

function expectHiddenTiles(tiles: readonly { high: number; low: number }[], count: number) {
  expect(tiles).toHaveLength(count);
  expect(tiles.every(tile => tile.high === -1 && tile.low === -1)).toBe(true);
}

describe("rooms", () => {
  it("returns per-player visible state without revealing hidden tiles", () => {
    const room = createRoom("p1");
    joinRoom(room.code, "p2");
    startGame(room.code, "p1");

    const raw = getRoom(room.code).state;
    expect(raw).not.toBeNull();

    const visible = getVisibleGameState(room.code, "p1");

    expect(visible.players.p1.hand).toEqual(raw!.players.p1.hand);
    expectHiddenTiles(visible.players.p2.hand, raw!.players.p2.hand.length);
    expectHiddenTiles(visible.boneyard, raw!.boneyard.length);
    expectHiddenTiles(visible.deadTiles, raw!.deadTiles.length);
  });

  it("rejects starting a game by a socket that is not seated in the room", () => {
    const room = createRoom("host");
    joinRoom(room.code, "guest");

    expect(() => startGame(room.code, "intruder")).toThrow(/not a player/i);
    expect(getRoom(room.code).state).toBeNull();
  });

  it("does not restart a hand-over game and wipe scores", () => {
    const room = createRoom("host");
    joinRoom(room.code, "guest");
    startGame(room.code, "host");

    const started = getRoom(room.code).state;
    expect(started).not.toBeNull();
    getRoom(room.code).state = {
      ...started!,
      handOver: true,
      gameOver: false,
      players: {
        ...started!.players,
        host: { ...started!.players.host, score: 42 },
      },
    };

    expect(() => startGame(room.code, "host")).toThrow(/already/i);
    expect(getRoom(room.code).state?.players.host.score).toBe(42);
  });

  it("rejects next-hand requests by a socket that is not seated in the room", () => {
    const room = createRoom("host");
    joinRoom(room.code, "guest");
    startGame(room.code, "host");

    const started = getRoom(room.code).state;
    expect(started).not.toBeNull();
    getRoom(room.code).state = {
      ...started!,
      handOver: true,
      gameOver: false,
    };

    expect(() => nextHand(room.code, "intruder")).toThrow(/not a player/i);
    expect(getRoom(room.code).state?.handNumber).toBe(started!.handNumber);
  });
});
