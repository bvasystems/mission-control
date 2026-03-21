import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// GET — listar requisições (para tela de aprovação)
export async function GET(req: NextRequest) {
  const token = req.headers.get("x-mc-token");
  if (token !== process.env.MC_API_TOKEN) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") || "pending";

  try {
    const result = await db.query(
      `SELECT * FROM hire_requests WHERE status = $1 ORDER BY created_at DESC`,
      [status]
    );
    return NextResponse.json({ ok: true, data: result.rows });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// POST — criar nova requisição de contratação
export async function POST(req: NextRequest) {
  const token = req.headers.get("x-mc-token");
  if (token !== process.env.MC_API_TOKEN) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { agent_id, agent_name, agent_role, department, model, justification, requested_by } = body;

  if (!agent_id || !agent_name || !agent_role || !department) {
    return NextResponse.json({ error: "agent_id, agent_name, agent_role e department são obrigatórios" }, { status: 400 });
  }

  if (!/^[a-z0-9-]+$/.test(agent_id)) {
    return NextResponse.json({ error: "agent_id deve conter apenas letras minúsculas, números e hífen" }, { status: 400 });
  }

  try {
    const result = await db.query(
      `INSERT INTO hire_requests (requested_by, agent_id, agent_name, agent_role, department, model, justification)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [requested_by || "jota", agent_id, agent_name, agent_role, department, model || "anthropic/claude-sonnet-4-6", justification]
    );
    return NextResponse.json({ ok: true, data: result.rows[0] });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
