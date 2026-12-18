import { describe, expect, it } from "vitest";
import { randomUUID } from "crypto";
import * as Rooms from "./rooms";

function createStartedRoom() {
  const room = Rooms.createRoom(`host-${randomUUID()}`);
  const guestId = `guest-${randomUUID()}`;
  Rooms.joinRoom(room.code, guestId);
  Rooms.startGame(room.code, room.players[0]);
  expect(room.state).not.toBeNull();
  return { room, hostId: room.players[0], guestId };
}

describe("rooms security and state boundaries", () => {
  it("returns only viewer-visible state and masks hidden tile identities", () => {
    const { room, hostId, guestId } = createStartedRoom();

    expect(typeof (Rooms as any).getVisibleGameState).toBe("function");
    const visibleToHost = (Rooms as any).getVisibleGameState(room.state, hostId);

    expect(visibleToHost.players[hostId].hand).toEqual(room.state!.players[hostId].hand);
    expect(visibleToHost.players[guestId].hand).toHaveLength(room.state!.players[guestId].hand.length);
    expect(visibleToHost.players[guestId].hand.every((tile: any) => tile.high === -1 && tile.low === -1)).toBe(true);
    expect(visibleToHost.boneyard).toHaveLength(room.state!.boneyard.length);
    expect(visibleToHost.boneyard.every((tile: any) => tile.high === -1 && tile.low === -1)).toBe(true);
    expect(visibleToHost.deadTiles).toHaveLength(room.state!.deadTiles.length);
    expect(visibleToHost.deadTiles.every((tile: any) => tile.high === -1 && tile.low === -1)).toBe(true);
  });

  it("rejects game starts from sockets that are not seated players", () => {
    const room = Rooms.createRoom(`host-${randomUUID()}`);
    Rooms.joinRoom(room.code, `guest-${randomUUID()}`);

    expect(() => Rooms.startGame(room.code, `intruder-${randomUUID()}`)).toThrow(/not a player/i);
  });

  it("rejects starts over a completed hand so scores cannot be reset", () => {
    const { room, hostId } = createStartedRoom();
    room.state = {
      ...room.state!,
      handOver: true,
      gameOver: false,
      players: {
        ...room.state!.players,
        [hostId]: {
          ...room.state!.players[hostId],
          score: 25,
        },
      },
    };

    expect(() => Rooms.startGame(room.code, hostId)).toThrow(/already in progress/i);
    expect(room.state.players[hostId].score).toBe(25);
  });

  it("rejects next-hand requests from sockets that are not seated players", () => {
    const { room } = createStartedRoom();
    room.state = {
      ...room.state!,
      handOver: true,
      gameOver: false,
    };

    expect(() => Rooms.nextHand(room.code, `intruder-${randomUUID()}`)).toThrow(/not a player/i);
  });

  it("rejects game actions from sockets that are not seated players", () => {
    const { room } = createStartedRoom();

    expect(() => Rooms.act(room.code, `intruder-${randomUUID()}`, { type: "PASS" })).toThrow(/not a player/i);
  });

  it("rejects unsafe room configuration before it reaches tile generation or scoring", () => {
    expect(() => Rooms.createRoom(`host-${randomUUID()}`, { maxPips: 100_000_000 })).toThrow(/maxPips/i);
    expect(() => Rooms.createRoom(`host-${randomUUID()}`, { scoringMultiple: 0 })).toThrow(/scoringMultiple/i);
  });
});
