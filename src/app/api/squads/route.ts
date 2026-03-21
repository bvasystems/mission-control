import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyApiAuth } from "@/lib/apiAuth";

// GET /api/squads — lista todos os squads
export async function GET(req: NextRequest) {
  const auth = verifyApiAuth(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status"); // filtro opcional

  try {
    let query = `
      SELECT
        s.*,
        a.name AS leader_name,
        COUNT(DISTINCT sm.id) AS member_count,
        json_agg(
          json_build_object(
            'id', sm.id,
            'agent_id', sm.agent_id,
            'agent_name', ag.name,
            'role_in_squad', sm.role_in_squad,
            'skills', sm.skills,
            'order_index', sm.order_index,
            'status', sm.status
          ) ORDER BY sm.order_index
        ) FILTER (WHERE sm.id IS NOT NULL) AS members
      FROM squads s
      LEFT JOIN agents_status a ON s.leader_id = a.id
      LEFT JOIN squad_members sm ON sm.squad_id = s.id
      LEFT JOIN agents_status ag ON sm.agent_id = ag.id
    `;

    const params: unknown[] = [];
    if (status) {
      query += ` WHERE s.status = $1`;
      params.push(status);
    }

    query += ` GROUP BY s.id, a.name ORDER BY s.created_at DESC`;

    const result = await db.query(query, params);
    return NextResponse.json({ squads: result.rows });
  } catch (e) {
    console.error("[squads GET] error:", e);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }
}

// POST /api/squads — cria um novo squad (status=draft, aguarda aprovação)
export async function POST(req: NextRequest) {
  const auth = verifyApiAuth(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: 401 });

  try {
    const body = await req.json();
    const { name, objective, leader_id, members, created_by, metadata } = body;

    if (!name || !objective) {
      return NextResponse.json({ error: "name e objective são obrigatórios" }, { status: 400 });
    }

    // Cria o squad
    const squadResult = await db.query(
      `INSERT INTO squads (name, objective, leader_id, created_by, metadata)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [name, objective, leader_id || null, created_by || "jota", metadata || {}]
    );
    const squad = squadResult.rows[0];

    // Adiciona membros se fornecidos
    if (members && Array.isArray(members) && members.length > 0) {
      for (const m of members) {
        await db.query(
          `INSERT INTO squad_members (squad_id, agent_id, role_in_squad, skills, order_index)
           VALUES ($1, $2, $3, $4, $5)`,
          [squad.id, m.agent_id, m.role_in_squad, m.skills || [], m.order_index ?? 0]
        );
      }
    }

    return NextResponse.json({ squad }, { status: 201 });
  } catch (e) {
    console.error("[squads POST] error:", e);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }
}
