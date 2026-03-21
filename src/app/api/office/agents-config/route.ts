import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// Agentes fixos (hardcoded — os originais do escritório)
const STATIC_AGENTS = [
  {
    id: "joao", name: "João", role: "CEO / Operador",
    department: "diretoria", gender: "male",
    skinColor: "#f0c8a0", shirtColor: "#3b82f6", hairColor: "#1a1a1a", pantsColor: "#1e3a5f",
    hairStyle: "short", defaultRoom: "diretoria", spawnX: 505, spawnY: 180, isStatic: true,
  },
  {
    id: "faisca", name: "Faísca", role: "CTO / Líder",
    department: "diretoria", gender: "male",
    skinColor: "#f0c8a0", shirtColor: "#8b5cf6", hairColor: "#2d1b4e", pantsColor: "#3b2066",
    hairStyle: "short", defaultRoom: "diretoria", spawnX: 675, spawnY: 180, isStatic: true,
  },
  {
    id: "caio", name: "Caio", role: "Desenvolvedor",
    department: "desenvolvimento", gender: "male",
    skinColor: "#d4a574", shirtColor: "#10b981", hairColor: "#1a1a1a", pantsColor: "#064e3b",
    hairStyle: "curly", defaultRoom: "desenvolvimento", spawnX: 106, spawnY: 472, isStatic: true,
  },
  {
    id: "leticia", name: "Letícia", role: "Operações / Infra",
    department: "operacoes", gender: "female",
    skinColor: "#f0c8a0", shirtColor: "#f59e0b", hairColor: "#8b6914", pantsColor: "#78350f",
    hairStyle: "long", defaultRoom: "operacoes", spawnX: 691, spawnY: 495, isStatic: true,
  },
  {
    id: "clara", name: "Clara", role: "Desenvolvedora",
    department: "desenvolvimento", gender: "female",
    skinColor: "#e8b890", shirtColor: "#ec4899", hairColor: "#5c1a3a", pantsColor: "#831843",
    hairStyle: "medium", defaultRoom: "desenvolvimento", spawnX: 229, spawnY: 472, isStatic: true,
  },
];

// Posições de spawn disponíveis por departamento (para agentes dinâmicos)
const DEPT_SPAWN_SLOTS: Record<string, Array<{ x: number; y: number }>> = {
  diretoria:       [{ x: 780, y: 180 }, { x: 850, y: 180 }, { x: 780, y: 260 }],
  desenvolvimento: [{ x: 350, y: 472 }, { x: 470, y: 472 }, { x: 106, y: 550 }, { x: 229, y: 550 }],
  operacoes:       [{ x: 800, y: 495 }, { x: 691, y: 570 }, { x: 800, y: 570 }],
  design:          [{ x: 350, y: 350 }, { x: 450, y: 350 }, { x: 350, y: 430 }],
  rh:              [{ x: 660, y: 760 }, { x: 700, y: 800 }, { x: 740, y: 750 }],
};

const COLOR_PALETTES = [
  { skinColor: "#f0c8a0", shirtColor: "#6366f1", hairColor: "#2d1b4e", pantsColor: "#312e81" },
  { skinColor: "#d4a574", shirtColor: "#0ea5e9", hairColor: "#1a1a1a", pantsColor: "#0c4a6e" },
  { skinColor: "#e8b890", shirtColor: "#f43f5e", hairColor: "#5c1a3a", pantsColor: "#881337" },
  { skinColor: "#c68642", shirtColor: "#84cc16", hairColor: "#3a2010", pantsColor: "#365314" },
  { skinColor: "#f0c8a0", shirtColor: "#f97316", hairColor: "#92400e", pantsColor: "#7c2d12" },
  { skinColor: "#d4a574", shirtColor: "#a855f7", hairColor: "#4a044e", pantsColor: "#581c87" },
];

export const dynamic = "force-dynamic";

export async function GET() {
  // Buscar agentes dinâmicos do banco (provisionados via /hire)
  let dynamicAgents: Array<{
    id: string; name: string; role: string;
    department: string | null;
    metadata: Record<string, unknown> | null;
  }> = [];

  try {
    const result = await db.query(
      `SELECT id, name, role, department, metadata FROM agents_status
       WHERE hired_at IS NOT NULL
       ORDER BY hired_at ASC`
    );
    dynamicAgents = result.rows;
  } catch (err: unknown) {
    console.error("[agents-config] DB error:", err instanceof Error ? err.message : String(err));
    // banco indisponível — retorna só estáticos
  }

  // IDs excluídos: aliases de bridge, agentes de teste e IDs estáticos
  const EXCLUDED_IDS = new Set(["jota", "main", "faisca", "teste-agente", ...STATIC_AGENTS.map((a) => a.id)]);
  const newAgents = dynamicAgents.filter((a) => !EXCLUDED_IDS.has(a.id));

  // Mapear para AgentConfig
  const spawnCounters: Record<string, number> = {};

  const dynamicConfigs = newAgents.map((agent, idx) => {
    const meta = (agent.metadata || {}) as Record<string, unknown>;
    const dept = agent.department || (meta.department as string) || "desenvolvimento";
    const slots = DEPT_SPAWN_SLOTS[dept] || DEPT_SPAWN_SLOTS.desenvolvimento;

    const slotIdx = spawnCounters[dept] ?? 0;
    spawnCounters[dept] = slotIdx + 1;
    const spawn = slots[slotIdx % slots.length] || { x: 400 + idx * 60, y: 500 };

    const palette = COLOR_PALETTES[idx % COLOR_PALETTES.length];

    return {
      id: agent.id,
      name: agent.name,
      role: agent.role,
      department: dept,
      gender: (meta.gender as string) || "male",
      skinColor: (meta.skinColor as string) || palette.skinColor,
      shirtColor: (meta.shirtColor as string) || palette.shirtColor,
      hairColor: (meta.hairColor as string) || palette.hairColor,
      pantsColor: (meta.pantsColor as string) || palette.pantsColor,
      hairStyle: (meta.hairStyle as string) || "short",
      defaultRoom: (meta.defaultRoom as string) || dept,
      spawnX: (meta.spawnX as number) || spawn.x,
      spawnY: (meta.spawnY as number) || spawn.y,
      isStatic: false,
    };
  });

  return NextResponse.json({
    ok: true,
    data: [...STATIC_AGENTS, ...dynamicConfigs],
  });
}
