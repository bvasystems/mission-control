import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

const LEVELS: Record<string, string> = {
  L1: "Observer",
  L2: "Contributor",
  L3: "Operator",
  L4: "Trusted",
};

export const dynamic = "force-dynamic";

// PATCH — promover ou rebaixar agente
export async function PATCH(req: NextRequest) {
  const token = req.headers.get("x-mc-token");
  if (token !== process.env.MC_API_TOKEN) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { agent_id, to_level, reason, decided_by } = body;

  if (!agent_id || !to_level) {
    return NextResponse.json({ error: "agent_id e to_level são obrigatórios" }, { status: 400 });
  }

  if (!LEVELS[to_level]) {
    return NextResponse.json({ error: `Nível inválido: ${to_level}. Use L1, L2, L3 ou L4.` }, { status: 400 });
  }

  // Buscar nível atual
  const agentResult = await db.query(
    `SELECT id, name, level FROM agents_status WHERE id = $1`,
    [agent_id]
  );
  if (!agentResult.rows.length) {
    return NextResponse.json({ error: `Agente '${agent_id}' não encontrado` }, { status: 404 });
  }

  const agent = agentResult.rows[0];
  const fromLevel = agent.level || "L1";

  if (fromLevel === to_level) {
    return NextResponse.json({ error: `Agente já está em ${to_level}` }, { status: 409 });
  }

  // Aplicar mudança
  await db.query(
    `UPDATE agents_status SET level = $1, level_name = $2, reviewed_at = NOW() WHERE id = $3`,
    [to_level, LEVELS[to_level], agent_id]
  );

  // Registrar histórico
  await db.query(
    `INSERT INTO agent_level_history (agent_id, from_level, to_level, reason, decided_by)
     VALUES ($1, $2, $3, $4, $5)`,
    [agent_id, fromLevel, to_level, reason || null, decided_by || "joao"]
  );

  const action = to_level > fromLevel ? "Promovido" : "Rebaixado";

  // Convocar o agente ao RH por 3 minutos (best-effort, via DB)
  await db.query(
    `UPDATE agents_status SET summoned_to = 'rh', summoned_until = NOW() + INTERVAL '3 minutes' WHERE id = $1`,
    [agent_id]
  ).catch(() => null);

  return NextResponse.json({
    ok: true,
    data: {
      agent_id,
      name: agent.name,
      from_level: fromLevel,
      to_level,
      level_name: LEVELS[to_level],
      action,
    },
  });
}

// GET — histórico de levels de um agente
export async function GET(req: NextRequest) {
  const token = req.headers.get("x-mc-token");
  if (token !== process.env.MC_API_TOKEN) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const agentId = searchParams.get("agent_id");

  if (!agentId) {
    return NextResponse.json({ error: "agent_id obrigatório" }, { status: 400 });
  }

  const result = await db.query(
    `SELECT * FROM agent_level_history WHERE agent_id = $1 ORDER BY occurred_at DESC`,
    [agentId]
  );

  return NextResponse.json({ ok: true, data: result.rows });
}
