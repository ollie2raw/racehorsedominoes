import { describe, expect, it } from "vitest";
import * as Rooms from "./rooms";
import { getVisibleGameState } from "./rooms";
import { GameState } from "./game/types";

function createTwoPlayerRoom() {
  const room = Rooms.createRoom("host");
  Rooms.joinRoom(room.code, "guest");
  return room;
}

describe("rooms security and lifecycle", () => {
  it("rejects malicious room config before game start can allocate invalid tile sets", () => {
    expect(() => Rooms.createRoom("host", { maxPips: 50 })).toThrow(/maxPips/i);
    expect(() => Rooms.createRoom("host", { scoringMultiple: 0 })).toThrow(
      /scoringMultiple/i
    );
  });

  it("only room players can start a game", () => {
    const room = createTwoPlayerRoom();

    expect(() => Rooms.startGame(room.code, "intruder")).toThrow(/room player/i);
    expect(room.state).toBeNull();
  });

  it("startGame does not wipe scores by restarting between hands", () => {
    const room = createTwoPlayerRoom();
    Rooms.startGame(room.code, "host");
    const state = room.state as GameState;
    room.state = {
      ...state,
      handOver: true,
      players: {
        ...state.players,
        host: { ...state.players.host, score: 25 },
        guest: { ...state.players.guest, score: 10 },
      },
    };

    expect(() => Rooms.startGame(room.code, "host")).toThrow(/already/i);
    expect(room.state?.players.host.score).toBe(25);
    expect(room.state?.players.guest.score).toBe(10);
  });

  it("only room players can advance to the next hand", () => {
    const room = createTwoPlayerRoom();
    Rooms.startGame(room.code, "host");
    room.state = { ...(room.state as GameState), handOver: true };

    expect(() => Rooms.nextHand(room.code, "intruder")).toThrow(/room player/i);
  });

  it("builds a per-player visible state without exposing hidden tiles", () => {
    const room = createTwoPlayerRoom();
    Rooms.startGame(room.code, "host");

    expect(room.state).not.toBeNull();
    if (!room.state) return;

    const visibleToHost = getVisibleGameState(room.state, "host");
    const hiddenTile = { high: -1, low: -1 };

    expect(visibleToHost.players.host.hand).toEqual(room.state.players.host.hand);
    expect(visibleToHost.players.guest.hand).toEqual(
      room.state.players.guest.hand.map(() => hiddenTile)
    );
    expect(visibleToHost.boneyard).toEqual(room.state.boneyard.map(() => hiddenTile));
    expect(visibleToHost.deadTiles).toEqual(room.state.deadTiles.map(() => hiddenTile));
  });
});
