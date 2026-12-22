import { describe, expect, it } from "vitest";
import {
  act,
  createRoom,
  getVisibleGameState,
  joinRoom,
  nextHand,
  startGame,
} from "./rooms";
import { GameState, Tile } from "./game/types";

function hiddenTiles(count: number): Tile[] {
  return Array.from({ length: count }, () => ({ high: -1, low: -1 }));
}

function forceHandOver(state: GameState, scores: Record<string, number>): GameState {
  const players = { ...state.players };
  for (const [id, score] of Object.entries(scores)) {
    players[id] = { ...players[id], score };
  }

  return {
    ...state,
    players,
    handOver: true,
    gameOver: false,
    winnerId: null,
  };
}

describe("room security and lifecycle behavior", () => {
  it("hides opponent hands, boneyard tiles, and dead tiles from visible state", () => {
    const room = createRoom("visible-host");
    joinRoom(room.code, "visible-guest");
    startGame(room.code, "visible-host");

    expect(room.state).not.toBeNull();
    const rawState = room.state!;
    const visibleState = getVisibleGameState(rawState, "visible-host");

    expect(visibleState.players["visible-host"].hand).toEqual(
      rawState.players["visible-host"].hand
    );
    expect(visibleState.players["visible-guest"].hand).toEqual(
      hiddenTiles(rawState.players["visible-guest"].hand.length)
    );
    expect(visibleState.boneyard).toEqual(hiddenTiles(rawState.boneyard.length));
    expect(visibleState.deadTiles).toEqual(hiddenTiles(rawState.deadTiles.length));
  });

  it("requires a seated player to start a game", () => {
    const room = createRoom("start-host");
    joinRoom(room.code, "start-guest");

    expect(() => startGame(room.code, "intruder")).toThrow(/player in this room/i);
    expect(room.state).toBeNull();
  });

  it("does not allow game:start to reset scores between hands", () => {
    const room = createRoom("restart-host");
    joinRoom(room.code, "restart-guest");
    startGame(room.code, "restart-host");

    room.state = forceHandOver(room.state!, {
      "restart-host": 25,
      "restart-guest": 10,
    });

    expect(() => startGame(room.code, "restart-host")).toThrow(/already started/i);
    expect(room.state.players["restart-host"].score).toBe(25);
    expect(room.state.players["restart-guest"].score).toBe(10);
  });

  it("requires a seated player to start the next hand", () => {
    const room = createRoom("next-host");
    joinRoom(room.code, "next-guest");
    startGame(room.code, "next-host");
    room.state = forceHandOver(room.state!, {
      "next-host": 15,
      "next-guest": 5,
    });

    expect(() => nextHand(room.code, "intruder")).toThrow(/player in this room/i);
    expect(room.state.handOver).toBe(true);
    expect(room.state.players["next-host"].score).toBe(15);
  });

  it("requires a seated player to submit actions", () => {
    const room = createRoom("act-host");
    joinRoom(room.code, "act-guest");
    startGame(room.code, "act-host");

    expect(() => act(room.code, "intruder", { type: "PASS" })).toThrow(
      /player in this room/i
    );
  });
});
