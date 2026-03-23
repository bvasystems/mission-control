import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guardApiRoute } from "@/lib/apiAuth";

function normalizeAgentId(id?: string | null) {
  if (!id) return null;
  const normalized = id
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (["faisca", "faísca", "jota", "main"].includes(normalized)) return "main";
  return id;
}

// GET /api/squads/[id] — detalhes completos do squad
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = guardApiRoute(req); if (guard) return guard;

  const { id } = await params;

  try {
    const squadResult = await db.query(
      `SELECT s.*, a.name AS leader_name
       FROM squads s
       LEFT JOIN agents_status a ON s.leader_id = a.id
       WHERE s.id = $1`,
      [id]
    );

    if (squadResult.rows.length === 0) {
      return NextResponse.json({ error: "Squad não encontrado" }, { status: 404 });
    }

    const squad = squadResult.rows[0];

    const membersResult = await db.query(
      `SELECT sm.*, ag.name AS agent_name, ag.role, ag.department, ag.level_name
       FROM squad_members sm
       JOIN agents_status ag ON sm.agent_id = ag.id
       WHERE sm.squad_id = $1
       ORDER BY sm.order_index`,
      [id]
    );

    const runsResult = await db.query(
      `SELECT * FROM squad_runs WHERE squad_id = $1 ORDER BY started_at DESC LIMIT 10`,
      [id]
    );

    return NextResponse.json({
      squad,
      members: membersResult.rows,
      runs: runsResult.rows,
    });
  } catch (e) {
    console.error("[squads/[id] GET] error:", e);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }
}

// PATCH /api/squads/[id] — atualiza status, nome, objetivo, leader
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = guardApiRoute(req); if (guard) return guard;

  const { id } = await params;

  try {
    const body = await req.json();
    const { status, name, objective, leader_id, metadata } = body;
    const normalizedLeaderId = normalizeAgentId(leader_id);

    const fields: string[] = [];
    const values: unknown[] = [];
    let i = 1;

    if (status !== undefined) {
      fields.push(`status = $${i++}`);
      values.push(status);
      if (status === "active") fields.push(`started_at = NOW()`);
      if (status === "completed" || status === "failed") fields.push(`completed_at = NOW()`);
    }
    if (name !== undefined) { fields.push(`name = $${i++}`); values.push(name); }
    if (objective !== undefined) { fields.push(`objective = $${i++}`); values.push(objective); }
    if (leader_id !== undefined) { fields.push(`leader_id = $${i++}`); values.push(normalizedLeaderId); }
    if (metadata !== undefined) { fields.push(`metadata = $${i++}`); values.push(metadata); }

    if (fields.length === 0) {
      return NextResponse.json({ error: "Nenhum campo para atualizar" }, { status: 400 });
    }

    values.push(id);
    const result = await db.query(
      `UPDATE squads SET ${fields.join(", ")} WHERE id = $${i} RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "Squad não encontrado" }, { status: 404 });
    }

    return NextResponse.json({ squad: result.rows[0] });
  } catch (e) {
    console.error("[squads/[id] PATCH] error:", e);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }
}

// DELETE /api/squads/[id] — remove squad (só se draft)
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = guardApiRoute(req); if (guard) return guard;

  const { id } = await params;

  try {
    const check = await db.query(`SELECT status FROM squads WHERE id = $1`, [id]);
    if (check.rows.length === 0) {
      return NextResponse.json({ error: "Squad não encontrado" }, { status: 404 });
    }
    if (check.rows[0].status === "active") {
      return NextResponse.json({ error: "Não é possível excluir squad ativo" }, { status: 409 });
    }

    await db.query(`DELETE FROM squads WHERE id = $1`, [id]);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[squads/[id] DELETE] error:", e);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }
}
