import { describe, expect, it } from "vitest";
import {
  act,
  createRoom,
  getVisibleGameState,
  joinRoom,
  nextHand,
  startGame,
} from "./rooms";
import { GameState } from "./game/types";

function startedRoom() {
  const room = createRoom("player-a");
  joinRoom(room.code, "player-b");
  startGame(room.code, "player-a");
  if (!room.state) throw new Error("expected started room");
  return room;
}

describe("rooms security and lifecycle", () => {
  it("redacts opponent hands and hidden tiles from visible game state", () => {
    const room = startedRoom();
    const state = room.state as GameState;
    const playerAHand = state.players["player-a"].hand;
    const playerBHand = state.players["player-b"].hand;

    const visible = getVisibleGameState(state, "player-a");

    expect(visible.players["player-a"].hand).toEqual(playerAHand);
    expect(visible.players["player-b"].hand).toHaveLength(playerBHand.length);
    expect(visible.players["player-b"].hand).toEqual(
      playerBHand.map(() => ({ high: -1, low: -1 }))
    );
    expect(visible.boneyard).toEqual(
      state.boneyard.map(() => ({ high: -1, low: -1 }))
    );
    expect(visible.deadTiles).toEqual(
      state.deadTiles.map(() => ({ high: -1, low: -1 }))
    );
  });

  it("rejects game lifecycle calls from sockets that are not seated players", () => {
    const room = createRoom("player-a");
    joinRoom(room.code, "player-b");

    expect(() => startGame(room.code, "spectator")).toThrow(/not a player/i);
    startGame(room.code, "player-a");

    room.state = {
      ...(room.state as GameState),
      handOver: true,
      gameOver: false,
    };
    expect(() => nextHand(room.code, "spectator")).toThrow(/not a player/i);
    expect(() => act(room.code, "spectator", { type: "PASS" })).toThrow(
      /not a player/i
    );
  });

  it("does not allow hand-over restarts to wipe accumulated scores", () => {
    const room = startedRoom();
    const state = room.state as GameState;
    room.state = {
      ...state,
      handOver: true,
      gameOver: false,
      players: {
        ...state.players,
        "player-a": { ...state.players["player-a"], score: 25 },
      },
    };

    expect(() => startGame(room.code, "player-a")).toThrow(
      /already been started/i
    );
    expect(room.state?.players["player-a"].score).toBe(25);
  });

  it("rejects hostile runtime config before tile generation or scoring", () => {
    expect(() => {
      const room = createRoom("player-a", { maxPips: 100 });
      joinRoom(room.code, "player-b");
      startGame(room.code, "player-a");
    }).toThrow(/maxPips/i);

    expect(() => {
      const room = createRoom("player-c", { scoringMultiple: 0 });
      joinRoom(room.code, "player-d");
      startGame(room.code, "player-c");
    }).toThrow(/scoringMultiple/i);
  });
});
