import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guardApiRoute } from "@/lib/apiAuth";

// GET /api/squads — lista todos os squads (v2)
export async function GET(req: NextRequest) {
  const guard = guardApiRoute(req); if (guard) return guard;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");

  try {
    const params: unknown[] = [];
    let where = "";
    if (status) {
      where = "WHERE s.status = $1";
      params.push(status);
    }

    const result = await db.query(
      `SELECT
         s.id, s.name, s.objective, s.status, s.leader_id,
         s.created_by, s.created_at, s.started_at, s.completed_at,
         a.name AS leader_name,
         COUNT(DISTINCT sm.id) AS member_count,
         json_agg(
           json_build_object(
             'id',           sm.id,
             'agent_id',     sm.agent_id,
             'agent_name',   COALESCE(ag.name, sm.agent_id),
             'role_in_squad',sm.role_in_squad,
             'order_index',  sm.order_index,
             'status',       sm.status
           ) ORDER BY sm.order_index
         ) FILTER (WHERE sm.id IS NOT NULL) AS members
       FROM squads_v2 s
       LEFT JOIN agents        a  ON a.id  = s.leader_id
       LEFT JOIN squad_members_v2 sm ON sm.squad_id = s.id
       LEFT JOIN agents        ag ON ag.id = sm.agent_id
       ${where}
       GROUP BY s.id, s.name, s.objective, s.status, s.leader_id,
                s.created_by, s.created_at, s.started_at, s.completed_at, a.name
       ORDER BY s.created_at DESC`,
      params
    );

    return NextResponse.json({ squads: result.rows });
  } catch (e) {
    console.error("[squads GET] error:", e);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }
}

// POST /api/squads — cria novo squad (v2)
export async function POST(req: NextRequest) {
  const guard = guardApiRoute(req); if (guard) return guard;

  try {
    const body = await req.json();
    const {
      name,
      objective,
      leader_id = "faisca",
      created_by = "agent",
      members = [],
    } = body;

    if (!name || !objective) {
      return NextResponse.json({ error: "name e objective são obrigatórios" }, { status: 400 });
    }

    const squadId = `squad-${Date.now()}`;
    await db.query(
      `INSERT INTO squads_v2 (id, name, objective, leader_id, created_by, status, created_at)
       VALUES ($1, $2, $3, $4, $5, 'draft', NOW())`,
      [squadId, name, objective, leader_id, created_by]
    );

    if (members.length > 0) {
      for (let i = 0; i < members.length; i++) {
        const m = members[i];
        const memberId = `sm-${Date.now()}-${i}`;
        await db.query(
          `INSERT INTO squad_members_v2 (id, squad_id, agent_id, role_in_squad, order_index, status)
           VALUES ($1, $2, $3, $4, $5, 'pending')
           ON CONFLICT DO NOTHING`,
          [memberId, squadId, m.agent_id, m.role_in_squad || m.role || "", i + 1]
        ).catch(() => null);
      }
    }

    // Retorna o squad recém-criado
    const result = await db.query(
      `SELECT s.*, a.name AS leader_name FROM squads_v2 s
       LEFT JOIN agents a ON a.id = s.leader_id WHERE s.id = $1`,
      [squadId]
    );

    return NextResponse.json({ squad: result.rows[0] }, { status: 201 });
  } catch (e) {
    console.error("[squads POST] error:", e);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }
}
