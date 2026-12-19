import { describe, expect, it } from "vitest";
import {
  createRoom,
  act,
  getVisibleGameState,
  joinRoom,
  nextHand,
  startGame,
} from "./rooms";

describe("room security and lifecycle", () => {
  it("masks hidden game state for each player view", () => {
    const room = createRoom("host");
    joinRoom(room.code, "guest");
    startGame(room.code, "host");

    const state = room.state!;
    const hostView = getVisibleGameState(state, "host");

    expect(hostView.players.host.hand).toEqual(state.players.host.hand);
    expect(hostView.players.guest.hand).toHaveLength(state.players.guest.hand.length);
    expect(hostView.players.guest.hand.every(tile => tile.high === -1 && tile.low === -1)).toBe(true);
    expect(hostView.boneyard).toHaveLength(state.boneyard.length);
    expect(hostView.boneyard.every(tile => tile.high === -1 && tile.low === -1)).toBe(true);
    expect(hostView.deadTiles).toHaveLength(state.deadTiles.length);
    expect(hostView.deadTiles.every(tile => tile.high === -1 && tile.low === -1)).toBe(true);
  });

  it("rejects game start requests from sockets that are not seated players", () => {
    const room = createRoom("host");
    joinRoom(room.code, "guest");

    expect(() => startGame(room.code, "intruder")).toThrow(/player/i);
    expect(room.state).toBeNull();
  });

  it("does not reset scores when game:start is called between hands", () => {
    const room = createRoom("host");
    joinRoom(room.code, "guest");
    startGame(room.code, "host");

    room.state = {
      ...room.state!,
      handOver: true,
      gameOver: false,
      players: {
        ...room.state!.players,
        host: { ...room.state!.players.host, score: 12 },
        guest: { ...room.state!.players.guest, score: 7 },
      },
    };

    expect(() => startGame(room.code, "host")).toThrow(/already|next hand|progress/i);
    expect(room.state.players.host.score).toBe(12);
    expect(room.state.players.guest.score).toBe(7);
  });

  it("rejects next-hand requests from sockets that are not seated players", () => {
    const room = createRoom("host");
    joinRoom(room.code, "guest");
    startGame(room.code, "host");

    room.state = {
      ...room.state!,
      handOver: true,
      gameOver: false,
    };

    expect(() => nextHand(room.code, "intruder")).toThrow(/player/i);
    expect(room.state.handNumber).toBe(1);
  });

  it("rejects game actions from sockets that are not seated players", () => {
    const room = createRoom("host");
    joinRoom(room.code, "guest");
    startGame(room.code, "host");

    expect(() => act(room.code, "intruder", { type: "PASS" })).toThrow(/player/i);
  });
});
