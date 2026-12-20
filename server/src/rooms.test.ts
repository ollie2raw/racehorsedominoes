import { describe, expect, it } from "vitest";
import {
  createRoom,
  joinRoom,
  startGame,
  nextHand,
  act,
  getVisibleGameState,
} from "./rooms";

describe("rooms authorization", () => {
  it("rejects game starts from sockets that are not seated players", () => {
    const room = createRoom("host-start");
    joinRoom(room.code, "guest-start");

    expect(() => startGame(room.code, "intruder-start")).toThrow(
      "Only room players"
    );
  });

  it("rejects restarts before the game is over so scores are not erased", () => {
    const room = createRoom("host-restart");
    joinRoom(room.code, "guest-restart");
    startGame(room.code, "host-restart");
    if (!room.state) throw new Error("expected started game");
    room.state = {
      ...room.state,
      handOver: true,
      players: {
        ...room.state.players,
        "host-restart": {
          ...room.state.players["host-restart"],
          score: 25,
        },
      },
    };

    expect(() => startGame(room.code, "host-restart")).toThrow(
      "Game is already in progress"
    );
    expect(room.state.players["host-restart"].score).toBe(25);
  });

  it("rejects next hand requests from sockets that are not seated players", () => {
    const room = createRoom("host-next");
    joinRoom(room.code, "guest-next");
    startGame(room.code, "host-next");
    if (!room.state) throw new Error("expected started game");
    room.state = { ...room.state, handOver: true };

    expect(() => nextHand(room.code, "intruder-next")).toThrow(
      "Only room players"
    );
  });

  it("rejects actions from sockets that are not seated players", () => {
    const room = createRoom("host-action");
    joinRoom(room.code, "guest-action");
    startGame(room.code, "host-action");

    expect(() =>
      act(room.code, "intruder-action", { type: "PASS" })
    ).toThrow("Only room players");
  });
});

describe("visible room state", () => {
  it("hides opponent hand, boneyard, and dead tile identities", () => {
    const room = createRoom("host-visible");
    joinRoom(room.code, "guest-visible");
    startGame(room.code, "host-visible");
    if (!room.state) throw new Error("expected started game");

    const visible = getVisibleGameState(room.state, "host-visible");
    const hiddenTile = { high: -1, low: -1 };

    expect(visible.players["host-visible"].hand).toEqual(
      room.state.players["host-visible"].hand
    );
    expect(visible.players["guest-visible"].hand).toHaveLength(
      room.state.players["guest-visible"].hand.length
    );
    expect(visible.players["guest-visible"].hand).toEqual(
      room.state.players["guest-visible"].hand.map(() => hiddenTile)
    );
    expect(visible.boneyard).toEqual(room.state.boneyard.map(() => hiddenTile));
    expect(visible.deadTiles).toEqual(
      room.state.deadTiles.map(() => hiddenTile)
    );
  });
});

describe("room config validation", () => {
  it("rejects room configs that would generate an oversized tile set", () => {
    expect(() => createRoom("host-config-max-pips", { maxPips: 100_000 })).toThrow(
      "Invalid maxPips"
    );
  });

  it("rejects room configs that would corrupt scoring math", () => {
    expect(() =>
      createRoom("host-config-scoring", { scoringMultiple: 0 })
    ).toThrow("Invalid scoringMultiple");
  });
});
