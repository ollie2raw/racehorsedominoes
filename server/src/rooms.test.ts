import { describe, expect, it } from "vitest";

import {
  act,
  createRoom,
  getVisibleGameState,
  joinRoom,
  nextHand,
  startGame,
} from "./rooms";
import { createInitialState } from "./game/engine";

describe("rooms security and lifecycle", () => {
  it("redacts private state for non-owner players", () => {
    const room = createRoom("player-a");
    joinRoom(room.code, "player-b");
    startGame(room.code, "player-a");

    const visibleToA = getVisibleGameState(room.code, "player-a");

    expect(visibleToA.players["player-a"].hand).toEqual(
      room.state?.players["player-a"].hand
    );
    expect(visibleToA.players["player-b"].hand).toHaveLength(
      room.state?.players["player-b"].hand.length ?? 0
    );
    expect(visibleToA.players["player-b"].hand).toEqual(
      expect.arrayContaining([{ high: -1, low: -1 }])
    );
    expect(visibleToA.boneyard).toHaveLength(room.state?.boneyard.length ?? 0);
    expect(visibleToA.boneyard.every(tile => tile.high === -1 && tile.low === -1)).toBe(true);
    expect(visibleToA.deadTiles).toHaveLength(room.state?.deadTiles.length ?? 0);
    expect(visibleToA.deadTiles.every(tile => tile.high === -1 && tile.low === -1)).toBe(true);
  });

  it("rejects lifecycle calls from sockets that are not room players", () => {
    const room = createRoom("player-a");
    joinRoom(room.code, "player-b");

    expect(() => startGame(room.code, "intruder")).toThrow(/room player/i);

    startGame(room.code, "player-a");
    room.state = { ...room.state!, handOver: true };

    expect(() => nextHand(room.code, "intruder")).toThrow(/room player/i);
  });

  it("does not restart an unfinished match and wipe scores between hands", () => {
    const room = createRoom("player-a");
    joinRoom(room.code, "player-b");
    startGame(room.code, "player-a");

    room.state = {
      ...room.state!,
      handOver: true,
      gameOver: false,
      players: {
        ...room.state!.players,
        "player-a": {
          ...room.state!.players["player-a"],
          score: 25,
        },
      },
    };

    expect(() => startGame(room.code, "player-a")).toThrow(/already in progress/i);
    expect(room.state.players["player-a"].score).toBe(25);
  });

  it("rejects actions from sockets that are not room players", () => {
    const room = createRoom("player-a");
    joinRoom(room.code, "player-b");
    startGame(room.code, "player-a");

    expect(() => act(room.code, "intruder", { type: "PASS" })).toThrow(/room player/i);
  });
});

describe("game config validation", () => {
  it("rejects unsafe numeric and enum config values", () => {
    expect(() => createInitialState(["A", "B"], { maxPips: Infinity })).toThrow(/maxPips/i);
    expect(() => createInitialState(["A", "B"], { maxPips: 50000 })).toThrow(/maxPips/i);
    expect(() => createInitialState(["A", "B"], { scoringMultiple: 0 })).toThrow(/scoringMultiple/i);
    expect(() =>
      createInitialState(["A", "B"], { blockedHandRule: "dropDatabase" as never })
    ).toThrow(/blockedHandRule/i);
  });
});
