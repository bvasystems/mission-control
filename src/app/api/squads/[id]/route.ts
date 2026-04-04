import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guardApiRoute } from "@/lib/apiAuth";

// GET /api/squads/[id] — detalhes completos do squad (v2)
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = guardApiRoute(req); if (guard) return guard;

  const { id } = await params;

  try {
    const squadResult = await db.query(
      `SELECT s.*, COALESCE(a.name, s.leader_id) AS leader_name
       FROM squads_v2 s
       LEFT JOIN agents a ON a.id = s.leader_id
       WHERE s.id = $1`,
      [id]
    );

    if (squadResult.rows.length === 0) {
      return NextResponse.json({ error: "Squad não encontrado" }, { status: 404 });
    }

    const squad = squadResult.rows[0];

    const membersResult = await db.query(
      `SELECT sm.*, COALESCE(ag.name, sm.agent_id) AS agent_name,
              ag.role, ag.department, ag.level_name
       FROM squad_members_v2 sm
       LEFT JOIN agents ag ON ag.id = sm.agent_id
       WHERE sm.squad_id = $1
       ORDER BY sm.order_index`,
      [id]
    );

    const runsResult = await db.query(
      `SELECT * FROM squad_runs WHERE squad_id = $1 ORDER BY started_at DESC LIMIT 10`,
      [id]
    ).catch(() => ({ rows: [] }));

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

// PATCH /api/squads/[id] — atualiza status ou dados do squad (v2)
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = guardApiRoute(req); if (guard) return guard;

  const { id } = await params;

  try {
    const body = await req.json();
    const { status, name, objective } = body;

    const sets: string[] = [];
    const vals: unknown[] = [];

    if (status) { vals.push(status); sets.push(`status = $${vals.length}`); }
    if (name)   { vals.push(name);   sets.push(`name = $${vals.length}`); }
    if (objective) { vals.push(objective); sets.push(`objective = $${vals.length}`); }

    if (sets.length === 0) {
      return NextResponse.json({ error: "Nenhum campo para atualizar" }, { status: 400 });
    }

    vals.push(id);
    await db.query(
      `UPDATE squads_v2 SET ${sets.join(", ")} WHERE id = $${vals.length}`,
      vals
    );

    const result = await db.query(`SELECT * FROM squads_v2 WHERE id = $1`, [id]);
    return NextResponse.json({ squad: result.rows[0] });
  } catch (e) {
    console.error("[squads/[id] PATCH] error:", e);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }
}

// DELETE /api/squads/[id]
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = guardApiRoute(req); if (guard) return guard;

  const { id } = await params;

  try {
    await db.query(`DELETE FROM squads_v2 WHERE id = $1`, [id]);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[squads/[id] DELETE] error:", e);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }
}
