import { describe, expect, it } from "vitest";

import {
  act,
  createRoom,
  getVisibleGameState,
  joinRoom,
  nextHand,
  startGame,
  type Room,
} from "./rooms";

function createTwoPlayerRoom(): Room {
  const room = createRoom(`host-${crypto.randomUUID()}`);
  joinRoom(room.code, `guest-${crypto.randomUUID()}`);
  return room;
}

describe("room security and state visibility", () => {
  it("only room players can start a game", () => {
    const room = createTwoPlayerRoom();

    expect(() => startGame(room.code, "intruder")).toThrow(
      "Not a player in this room."
    );
    expect(room.state).toBeNull();
  });

  it("masks hidden tile identities from each player's visible state", () => {
    const room = createTwoPlayerRoom();
    const [playerA, playerB] = room.players;
    startGame(room.code, playerA);

    const visibleToA = getVisibleGameState(room.code, playerA);
    const hiddenTile = { high: -1, low: -1 };

    expect(visibleToA.players[playerA].hand).toEqual(
      room.state?.players[playerA].hand
    );
    expect(visibleToA.players[playerB].hand).toEqual(
      Array(room.state?.players[playerB].hand.length).fill(hiddenTile)
    );
    expect(visibleToA.boneyard).toEqual(
      Array(room.state?.boneyard.length).fill(hiddenTile)
    );
    expect(visibleToA.deadTiles).toEqual(
      Array(room.state?.deadTiles.length).fill(hiddenTile)
    );
  });

  it("does not allow startGame to reset scores between hands", () => {
    const room = createTwoPlayerRoom();
    const [playerA] = room.players;
    startGame(room.code, playerA);

    room.state = {
      ...room.state!,
      handOver: true,
      gameOver: false,
      players: {
        ...room.state!.players,
        [playerA]: {
          ...room.state!.players[playerA],
          score: 25,
        },
      },
    };

    expect(() => startGame(room.code, playerA)).toThrow(
      "Game is already in progress."
    );
    expect(room.state.players[playerA].score).toBe(25);
  });

  it("only room players can advance to the next hand", () => {
    const room = createTwoPlayerRoom();
    const [playerA] = room.players;
    startGame(room.code, playerA);
    room.state = { ...room.state!, handOver: true, gameOver: false };

    expect(() => nextHand(room.code, "intruder")).toThrow(
      "Not a player in this room."
    );
  });

  it("only room players can submit game actions", () => {
    const room = createTwoPlayerRoom();
    const [playerA] = room.players;
    startGame(room.code, playerA);

    expect(() => act(room.code, "intruder", { type: "PASS" })).toThrow(
      "Not a player in this room."
    );
  });

  it("rejects unsafe room configuration before a game can allocate tiles", () => {
    expect(() =>
      createRoom(`host-${crypto.randomUUID()}`, { maxPips: 100 })
    ).toThrow("Invalid maxPips.");

    expect(() =>
      createRoom(`host-${crypto.randomUUID()}`, { scoringMultiple: 0 })
    ).toThrow("Invalid scoringMultiple.");
  });
});
