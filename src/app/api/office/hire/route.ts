import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

const BRIDGE_URL = process.env.BRIDGE_URL || "http://localhost:8788";
const BRIDGE_TOKEN = process.env.BRIDGE_TOKEN || "";

// Departamentos válidos e suas salas no Virtual Office
const DEPARTMENT_ROOMS: Record<string, { room: string; spawnX: number; spawnY: number }> = {
  diretoria:     { room: "diretoria",     spawnX: 505, spawnY: 280 },
  desenvolvimento: { room: "desenvolvimento", spawnX: 350, spawnY: 472 },
  operacoes:     { room: "operacoes",     spawnX: 700, spawnY: 495 },
  design:        { room: "design",        spawnX: 350, spawnY: 350 },
  marketing:     { room: "diretoria",     spawnX: 600, spawnY: 280 },
  rh:            { room: "rh",            spawnX: 660, spawnY: 760 },
};

// Paletas de cores pré-definidas por índice
const COLOR_PALETTES = [
  { skinColor: "#f0c8a0", shirtColor: "#6366f1", hairColor: "#2d1b4e", pantsColor: "#312e81" },
  { skinColor: "#d4a574", shirtColor: "#0ea5e9", hairColor: "#1a1a1a", pantsColor: "#0c4a6e" },
  { skinColor: "#e8b890", shirtColor: "#f43f5e", hairColor: "#5c1a3a", pantsColor: "#881337" },
  { skinColor: "#c68642", shirtColor: "#84cc16", hairColor: "#3a2010", pantsColor: "#365314" },
  { skinColor: "#f0c8a0", shirtColor: "#f97316", hairColor: "#92400e", pantsColor: "#7c2d12" },
  { skinColor: "#d4a574", shirtColor: "#a855f7", hairColor: "#4a044e", pantsColor: "#581c87" },
];

export async function POST(req: NextRequest) {
  // Auth via MC token
  const token = req.headers.get("x-mc-token");
  if (token !== process.env.MC_API_TOKEN) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    id: string;
    name: string;
    role: string;
    department: string;
    model?: string;
    skinColor?: string;
    shirtColor?: string;
    hairColor?: string;
    pantsColor?: string;
    hairStyle?: string;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const { id, name, role, department, model } = body;

  if (!id || !name || !role || !department) {
    return NextResponse.json({ error: "id, name, role e department são obrigatórios" }, { status: 400 });
  }

  if (!/^[a-z0-9-]+$/.test(id)) {
    return NextResponse.json({ error: "id deve conter apenas letras minúsculas, números e hífen" }, { status: 400 });
  }

  // 1. Chamar bridge para provisionar na VPS
  let bridgeData: Record<string, unknown> = {};
  try {
    const bridgeRes = await fetch(`${BRIDGE_URL}/agents/provision`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-bridge-token": BRIDGE_TOKEN,
      },
      body: JSON.stringify({ id, name, role, department, model }),
      signal: AbortSignal.timeout(65000),
    });

    const bridgeJson = await bridgeRes.json();
    if (!bridgeRes.ok) {
      return NextResponse.json(
        { error: `Bridge: ${bridgeJson.error || "provisionamento falhou"}` },
        { status: bridgeRes.status }
      );
    }
    bridgeData = bridgeJson.data || {};
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Falha ao chamar bridge: ${message}` }, { status: 500 });
  }

  // 2. Definir aparência
  const palette = COLOR_PALETTES[Math.floor(Math.random() * COLOR_PALETTES.length)];
  const roomConfig = DEPARTMENT_ROOMS[department] || DEPARTMENT_ROOMS.diretoria;
  const agentConfig = {
    id,
    name,
    role,
    department,
    model: model || "anthropic/claude-sonnet-4-6",
    skinColor: body.skinColor || palette.skinColor,
    shirtColor: body.shirtColor || palette.shirtColor,
    hairColor: body.hairColor || palette.hairColor,
    pantsColor: body.pantsColor || palette.pantsColor,
    hairStyle: body.hairStyle || "short",
    defaultRoom: roomConfig.room,
    spawnX: roomConfig.spawnX,
    spawnY: roomConfig.spawnY,
    status: "active",
    provisioned_at: new Date().toISOString(),
  };

  // 3. Salvar no banco (agents_status é a tabela correta — id text)
  const levelName = "Observer"; // Todo novo agente começa em L1
  try {
    await db.query(
      `INSERT INTO agents_status (id, name, role, level, level_name, status, department, metadata, hired_at)
       VALUES ($1, $2, $3, 'L1', $4, 'active', $5, $6, NOW())
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         role = EXCLUDED.role,
         level_name = EXCLUDED.level_name,
         department = EXCLUDED.department,
         metadata = EXCLUDED.metadata`,
      [id, name, role, levelName, agentConfig.department, JSON.stringify(agentConfig)]
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[hire] DB error:", message);
    // Não falha — VPS já provisionado, DB é best-effort
  }

  return NextResponse.json({
    ok: true,
    data: {
      ...agentConfig,
      bridgeOutput: bridgeData,
    },
  });
}
