import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// POST — convocar agente para uma sala (ex: RH para promoção/rebaixamento)
export async function POST(req: NextRequest) {
  const token = req.headers.get("x-mc-token");
  if (token !== process.env.MC_API_TOKEN) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { agent_id, room, duration_ms = 180_000 } = body;

  if (!agent_id || !room) {
    return NextResponse.json({ error: "agent_id e room são obrigatórios" }, { status: 400 });
  }

  const until = new Date(Date.now() + duration_ms);

  await db.query(
    `UPDATE agents_status SET summoned_to = $1, summoned_until = $2 WHERE id = $3`,
    [room, until, agent_id]
  );

  return NextResponse.json({ ok: true, data: { agent_id, room, until } });
}

// DELETE — dispensar convocação (agente volta para sua sala)
export async function DELETE(req: NextRequest) {
  const token = req.headers.get("x-mc-token");
  if (token !== process.env.MC_API_TOKEN) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const agent_id = searchParams.get("agent_id");

  if (!agent_id) {
    return NextResponse.json({ error: "agent_id obrigatório" }, { status: 400 });
  }

  await db.query(
    `UPDATE agents_status SET summoned_to = NULL, summoned_until = NULL WHERE id = $1`,
    [agent_id]
  );

  return NextResponse.json({ ok: true });
}

// GET — listar convocações ativas
export async function GET(req: NextRequest) {
  const token = req.headers.get("x-mc-token");
  if (token !== process.env.MC_API_TOKEN) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await db.query(
    `SELECT id, name, summoned_to, summoned_until FROM agents_status
     WHERE summoned_to IS NOT NULL AND (summoned_until IS NULL OR summoned_until > NOW())`
  );

  // Auto-limpar convocações expiradas
  await db.query(
    `UPDATE agents_status SET summoned_to = NULL, summoned_until = NULL
     WHERE summoned_until IS NOT NULL AND summoned_until <= NOW()`
  ).catch(() => null);

  return NextResponse.json({ ok: true, data: result.rows });
}
