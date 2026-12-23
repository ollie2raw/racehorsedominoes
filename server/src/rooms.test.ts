import { describe, expect, it } from "vitest";
import { createInitialState } from "./game/engine";
import { Tile } from "./game/types";
import { createRoom, joinRoom } from "./rooms";

function tile(high: number, low: number): Tile {
  return { high, low };
}

describe("rooms", () => {
  it("replaces a disconnected player in a waiting room before adding another seat", () => {
    const room = createRoom("socket-stale");

    const rejoined = joinRoom(room.code, "socket-new", id => id !== "socket-stale");

    expect(rejoined.players).toEqual(["socket-new"]);
    expect(rejoined.state).toBeNull();
  });

  it("lets a disconnected seated player rejoin a full room without losing game state", () => {
    const room = createRoom("socket-a");
    joinRoom(room.code, "socket-b");

    room.state = {
      ...createInitialState(["socket-a", "socket-b"]),
      playerIds: ["socket-a", "socket-b"],
      currentPlayerIndex: 0,
      handNumber: 1,
      handOpen: true,
      players: {
        "socket-a": {
          id: "socket-a",
          hand: [tile(6, 6), tile(6, 5)],
          score: 15,
        },
        "socket-b": {
          id: "socket-b",
          hand: [tile(1, 1)],
          score: 10,
        },
      },
    };

    const rejoined = joinRoom(room.code, "socket-c", id => id !== "socket-a");

    expect(rejoined.players).toEqual(["socket-c", "socket-b"]);
    expect(rejoined.state?.playerIds).toEqual(["socket-c", "socket-b"]);
    expect(rejoined.state?.currentPlayerIndex).toBe(0);
    expect(rejoined.state?.players["socket-c"]).toEqual({
      id: "socket-c",
      hand: [tile(6, 6), tile(6, 5)],
      score: 15,
    });
    expect(rejoined.state?.players["socket-a"]).toBeUndefined();
  });

  it("remaps the winner when a disconnected winning player rejoins", () => {
    const room = createRoom("socket-winner");
    joinRoom(room.code, "socket-b");

    room.state = {
      ...createInitialState(["socket-winner", "socket-b"]),
      playerIds: ["socket-winner", "socket-b"],
      players: {
        "socket-winner": {
          id: "socket-winner",
          hand: [],
          score: 60,
        },
        "socket-b": {
          id: "socket-b",
          hand: [tile(1, 1)],
          score: 10,
        },
      },
      handOver: true,
      gameOver: true,
      winnerId: "socket-winner",
    };

    const rejoined = joinRoom(
      room.code,
      "socket-new-winner",
      id => id !== "socket-winner"
    );

    expect(rejoined.state?.winnerId).toBe("socket-new-winner");
  });

  it("keeps rejecting a third player when both seated players are still connected", () => {
    const room = createRoom("socket-d");
    joinRoom(room.code, "socket-e");

    expect(() => joinRoom(room.code, "socket-f", () => true)).toThrow(
      "Room is full"
    );
  });
});
