import { GameState, Config, PlacementPosition, Move, Tile } from "./game/types";
import {
  createInitialState,
  startNewHand,
  drawUntilPlayableOrEmpty,
  applyMove,
  getLegalMoves,
  getOpenEnds,
  canDraw,
} from "./game/engine";

export type RoomCode = string;

export type Room = {
  code: RoomCode;
  players: string[];              // socket ids in seat order
  state: GameState | null;        // null until game started
  config: Partial<Config>;
};

const rooms = new Map<RoomCode, Room>();

type MutablePartialConfig = {
  -readonly [K in keyof Config]?: Config[K];
};

function requireIntegerInRange(
  value: unknown,
  name: keyof Config,
  min: number,
  max: number
): number {
  if (!Number.isInteger(value) || (value as number) < min || (value as number) > max) {
    throw new Error(`Invalid ${name}.`);
  }
  return value as number;
}

function sanitizeConfig(config: Partial<Config> = {}): Partial<Config> {
  const input = config as Record<string, unknown>;
  const sanitized: MutablePartialConfig = {};

  if ("maxPips" in input) {
    sanitized.maxPips = requireIntegerInRange(input.maxPips, "maxPips", 1, 12);
  }
  if ("tilesPerPlayer" in input) {
    sanitized.tilesPerPlayer = requireIntegerInRange(input.tilesPerPlayer, "tilesPerPlayer", 1, 20);
  }
  if ("deadTileCount" in input) {
    sanitized.deadTileCount = requireIntegerInRange(input.deadTileCount, "deadTileCount", 0, 100);
  }
  if ("scoringMultiple" in input) {
    sanitized.scoringMultiple = requireIntegerInRange(input.scoringMultiple, "scoringMultiple", 1, 20);
  }
  if ("winningScore" in input) {
    sanitized.winningScore = requireIntegerInRange(input.winningScore, "winningScore", 1, 10000);
  }
  if ("blockedHandRule" in input) {
    if (input.blockedHandRule !== "lowestPips" && input.blockedHandRule !== "noScore") {
      throw new Error("Invalid blockedHandRule.");
    }
    sanitized.blockedHandRule = input.blockedHandRule;
  }
  if ("endHandBonus" in input) {
    if (input.endHandBonus !== "sumOpponentPenalties" && input.endHandBonus !== "none") {
      throw new Error("Invalid endHandBonus.");
    }
    sanitized.endHandBonus = input.endHandBonus;
  }

  return sanitized;
}

function requireRoomPlayer(room: Room, socketId: string): void {
  if (!room.players.includes(socketId)) {
    throw new Error("Only room players may perform this action.");
  }
}

function hiddenTile(): Tile {
  return { high: -1, low: -1 };
}

function makeCode(len = 5): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < len; i++) {
    s += chars[Math.floor(Math.random() * chars.length)];
  }
  return s;
}

export function createRoom(
  hostSocketId: string,
  config: Partial<Config> = {}
): Room {
  let code = makeCode();
  while (rooms.has(code)) code = makeCode();

  const room: Room = {
    code,
    players: [hostSocketId],
    state: null,
    config: sanitizeConfig(config),
  };

  rooms.set(code, room);
  return room;
}

export function joinRoom(code: string, socketId: string): Room {
  const room = rooms.get(code);
  if (!room) throw new Error("Room not found.");

  if (!room.players.includes(socketId)) {
    if (room.players.length >= 2) {
      throw new Error("Room is full (v1 supports 2 players).");
    }
    room.players.push(socketId);
  }

  return room;
}

export function getRoom(code: string): Room {
  const room = rooms.get(code);
  if (!room) throw new Error("Room not found.");
  return room;
}

export function startGame(code: string, socketId: string): Room {
  const room = getRoom(code);
  requireRoomPlayer(room, socketId);

  if (room.players.length !== 2) {
    throw new Error("Need exactly 2 players to start.");
  }

  if (room.state && !room.state.gameOver) {
    throw new Error("Game is already in progress.");
  }

  const state0 = createInitialState(room.players, room.config);
  const state1 = startNewHand(state0);

  // Auto-draw for starting player until they can open
  const currentPlayerId = state1.playerIds[state1.currentPlayerIndex];
  const { state: state2 } = drawUntilPlayableOrEmpty(
    state1,
    currentPlayerId
  );

  room.state = state2;
  return room;
}

export function nextHand(code: string, socketId: string): Room {
  const room = getRoom(code);
  requireRoomPlayer(room, socketId);
  if (!room.state) throw new Error("Game not started.");

  if (!room.state.handOver) {
    throw new Error("Hand is not over yet.");
  }

  if (room.state.gameOver) {
    throw new Error("Game is over. Cannot start a new hand.");
  }

  // Start new hand
  const state1 = startNewHand(room.state);

  // Auto-draw for starting player until they can open
  const currentPlayerId = state1.playerIds[state1.currentPlayerIndex];
  const { state: state2 } = drawUntilPlayableOrEmpty(state1, currentPlayerId);

  room.state = state2;
  return room;
}

export interface ActionPayload {
  type: "DRAW" | "MOVE" | "PASS";
  move?: {
    tile: { high: number; low: number };
    position?: PlacementPosition;
    end?: "left" | "right";
  };
}

export function act(
  code: string,
  socketId: string,
  action: ActionPayload
): Room {
  const room = getRoom(code);
  requireRoomPlayer(room, socketId);
  if (!room.state) throw new Error("Game not started.");

  let state = room.state;

  const { type } = action;

  // ─────────────────────────────
  // DRAW
  // ─────────────────────────────
  if (type === "DRAW") {
    if (!canDraw(state, socketId)) {
      const currentId = state.playerIds[state.currentPlayerIndex];
      if (currentId !== socketId) {
        throw new Error("It's not your turn.");
      }
      if (state.boneyard.length === 0) {
        throw new Error("Boneyard is empty.");
      }
      throw new Error("You have a legal play — you may not draw.");
    }

    const res = drawUntilPlayableOrEmpty(state, socketId);
    room.state = res.state;
    return room;
  }

  // ─────────────────────────────
  // MOVE
  // ─────────────────────────────
  if (type === "MOVE") {
    if (!action.move) throw new Error("Move payload missing.");

    const { tile } = action.move;
    const position: PlacementPosition = action.move.position ?? action.move.end ?? "left";

    const move: Move = {
      type: "play",
      tile: { high: tile.high, low: tile.low },
      position,
    };

    room.state = applyMove(state, socketId, move);
    return room;
  }

  // ─────────────────────────────
  // PASS
  // ─────────────────────────────
  if (type === "PASS") {
    room.state = applyMove(state, socketId, { type: "pass" });
    return room;
  }

  throw new Error("Unknown action type.");
}

// Get legal moves for a player
export function getRoomLegalMoves(code: string, playerId: string) {
  const room = getRoom(code);
  if (!room.state) return [];

  const currentId = room.state.playerIds[room.state.currentPlayerIndex];
  if (currentId !== playerId) return [];

  return getLegalMoves(room.state, playerId);
}

// Check if player can draw
export function getRoomCanDraw(code: string, playerId: string): boolean {
  const room = getRoom(code);
  if (!room.state) return false;
  return canDraw(room.state, playerId);
}

// Expose getOpenEnds for client to know valid placements
export function getRoomOpenEnds(code: string) {
  const room = getRoom(code);
  if (!room.state) return [];
  return getOpenEnds(room.state.board);
}

export function getVisibleGameState(state: GameState, playerId: string): GameState {
  const visiblePlayers = Object.fromEntries(
    Object.entries(state.players).map(([id, player]) => [
      id,
      {
        ...player,
        hand: id === playerId ? player.hand : player.hand.map(hiddenTile),
      },
    ])
  ) as Record<string, GameState["players"][string]>;

  return {
    ...state,
    players: visiblePlayers,
    boneyard: state.boneyard.map(hiddenTile),
    deadTiles: state.deadTiles.map(hiddenTile),
  };
}
