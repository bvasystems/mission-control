// ── Room Assignment — with Idle Roaming ───────────────────────────────────────
// Agents roam between leisure areas when not working, changing every ~45s.
// Anchored agents spend most of their idle time in their own room.

import type { AgentConfig } from "../config/office-map";
import { IDLE_ROOMS } from "../config/office-map";

export interface RoomAssignmentInput {
  status: "active" | "idle" | "degraded" | "down";
  isInMeeting: boolean;
  hasActiveTasks: boolean;
  hasActiveDispatch: boolean;
  summonedToRoom?: string; // convocação explícita (ex: "rh" para review de nível)
}

// Roaming interval in ms — each agent changes area every ~45s
const ROAM_INTERVAL = 45_000;

// Agents that stay anchored to their room when idle (only leave occasionally)
// Value = probability of leaving (0 = never, 0.15 = 15% chance each cycle)
const ROOM_ANCHORED: Record<string, number> = {
  faisca:   0.10, // Faísca fica na diretoria 90% do tempo
  "rh-agent": 0.10, // Sofia fica no RH 90% do tempo
};

// Each agent gets a time offset so they don't all move at the same time
function agentHash(id: string): number {
  return id.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
}

export function determineRoom(
  agent: AgentConfig,
  input: RoomAssignmentInput
): string {
  // 1. Convocação explícita (ex: chamada ao RH para promoção/rebaixamento)
  if (input.summonedToRoom) {
    return input.summonedToRoom;
  }

  // 2. Meeting takes priority
  if (input.isInMeeting) {
    return "sala-reuniao";
  }

  // 2. Actively working → stay at desk
  if (input.hasActiveDispatch || input.hasActiveTasks) {
    return agent.defaultRoom;
  }

  // 3. Down/degraded → stay at desk (visible problem)
  if (input.status === "down" || input.status === "degraded") {
    return agent.defaultRoom;
  }

  // 4. Anchored agents: stay in defaultRoom unless rare leave cycle
  const leaveChance = ROOM_ANCHORED[agent.id];
  if (leaveChance !== undefined) {
    const hash = agentHash(agent.id);
    const offset = hash * 11_000;
    const cycle = Math.floor((Date.now() + offset) / ROAM_INTERVAL);
    // Use a deterministic pseudo-random per cycle — only leave on rare cycles
    const cycleRand = ((cycle * 1_234_567 + hash * 7_654_321) % 1_000) / 1_000;
    if (cycleRand >= leaveChance) {
      return agent.defaultRoom; // stay anchored
    }
    // On the rare leave cycle, pick a leisure room (not their own)
    const leisureRooms = IDLE_ROOMS.filter((r) => r !== agent.defaultRoom);
    const roomIndex = (cycle + hash) % leisureRooms.length;
    return leisureRooms[roomIndex];
  }

  // 5. Non-anchored agents: roam freely between leisure areas
  const hash = agentHash(agent.id);
  const offset = hash * 11_000;
  const cycle = Math.floor((Date.now() + offset) / ROAM_INTERVAL);
  const roomIndex = (cycle + hash) % IDLE_ROOMS.length;
  return IDLE_ROOMS[roomIndex];
}
