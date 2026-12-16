import { describe, expect, it } from "vitest";

import {
  createRoom,
  getVisibleGameState,
  joinRoom,
  nextHand,
  startGame,
} from "./rooms";

function startTwoPlayerRoom(config = {}) {
  const room = createRoom(`host-${crypto.randomUUID()}`, config);
  joinRoom(room.code, `guest-${crypto.randomUUID()}`);
  startGame(room.code, room.players[0]);
  if (!room.state) throw new Error("expected game state");
  return room;
}

describe("rooms security and state isolation", () => {
  it("masks opponent hands and hidden piles in visible game state", () => {
    const room = startTwoPlayerRoom();
    const viewerId = room.players[0];
    const opponentId = room.players[1];

    const visible = getVisibleGameState(room.state!, viewerId);

    expect(visible.players[viewerId].hand).toEqual(room.state!.players[viewerId].hand);
    expect(visible.players[opponentId].hand).toHaveLength(room.state!.players[opponentId].hand.length);
    expect(visible.players[opponentId].hand.every(tile => tile.high === -1 && tile.low === -1)).toBe(true);
    expect(visible.boneyard).toHaveLength(room.state!.boneyard.length);
    expect(visible.boneyard.every(tile => tile.high === -1 && tile.low === -1)).toBe(true);
    expect(visible.deadTiles).toHaveLength(room.state!.deadTiles.length);
    expect(visible.deadTiles.every(tile => tile.high === -1 && tile.low === -1)).toBe(true);
  });

  it("rejects game starts from sockets that are not room players", () => {
    const room = createRoom(`host-${crypto.randomUUID()}`);
    joinRoom(room.code, `guest-${crypto.randomUUID()}`);

    expect(() => startGame(room.code, `intruder-${crypto.randomUUID()}`)).toThrow(/not a player/i);
    expect(room.state).toBeNull();
  });

  it("does not let game:start wipe scores between hands", () => {
    const room = startTwoPlayerRoom();
    const hostId = room.players[0];
    const guestId = room.players[1];
    room.state = {
      ...room.state!,
      handOver: true,
      gameOver: false,
      players: {
        ...room.state!.players,
        [hostId]: { ...room.state!.players[hostId], score: 20 },
        [guestId]: { ...room.state!.players[guestId], score: 15 },
      },
    };

    expect(() => startGame(room.code, hostId)).toThrow(/already/i);
    expect(room.state!.players[hostId].score).toBe(20);
    expect(room.state!.players[guestId].score).toBe(15);
  });

  it("rejects next-hand requests from sockets that are not room players", () => {
    const room = startTwoPlayerRoom();
    room.state = { ...room.state!, handOver: true, gameOver: false };

    expect(() => nextHand(room.code, `intruder-${crypto.randomUUID()}`)).toThrow(/not a player/i);
  });

  it("rejects room configs that can exhaust resources or corrupt score math", () => {
    expect(() => createRoom(`host-${crypto.randomUUID()}`, { maxPips: 20_000 })).toThrow(/maxPips/i);
    expect(() => createRoom(`host-${crypto.randomUUID()}`, { scoringMultiple: 0 })).toThrow(/scoringMultiple/i);
  });
});
