import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

const BRIDGE_URL = process.env.BRIDGE_URL || "http://localhost:8788";
const BRIDGE_TOKEN = process.env.BRIDGE_TOKEN || "";

// PATCH — aprovar ou rejeitar
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const token = req.headers.get("x-mc-token");
  if (token !== process.env.MC_API_TOKEN) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const body = await req.json();
  const { action, decided_by } = body; // action: "approve" | "reject"

  if (!["approve", "reject"].includes(action)) {
    return NextResponse.json({ error: "action deve ser 'approve' ou 'reject'" }, { status: 400 });
  }

  // Buscar requisição
  const reqResult = await db.query(`SELECT * FROM hire_requests WHERE id = $1`, [id]);
  if (!reqResult.rows.length) {
    return NextResponse.json({ error: "Requisição não encontrada" }, { status: 404 });
  }

  const hireReq = reqResult.rows[0];
  if (hireReq.status !== "pending") {
    return NextResponse.json({ error: `Requisição já está ${hireReq.status}` }, { status: 409 });
  }

  if (action === "reject") {
    await db.query(
      `UPDATE hire_requests SET status = 'rejected', decided_by = $1, decided_at = NOW() WHERE id = $2`,
      [decided_by || "joao", id]
    );
    return NextResponse.json({ ok: true, data: { status: "rejected" } });
  }

  // Aprovar — executar contratação
  await db.query(
    `UPDATE hire_requests SET status = 'approved', decided_by = $1, decided_at = NOW() WHERE id = $2`,
    [decided_by || "joao", id]
  );

  // Chamar bridge para provisionar
  try {
    const bridgeRes = await fetch(`${BRIDGE_URL}/agents/provision`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-bridge-token": BRIDGE_TOKEN },
      body: JSON.stringify({
        id: hireReq.agent_id,
        name: hireReq.agent_name,
        role: hireReq.agent_role,
        department: hireReq.department,
        model: hireReq.model,
      }),
      signal: AbortSignal.timeout(65000),
    });

    const bridgeJson = await bridgeRes.json();
    if (!bridgeRes.ok) {
      throw new Error(bridgeJson.error || "bridge failed");
    }

    // Salvar em agents_status
    await db.query(
      `INSERT INTO agents_status (id, name, role, level, level_name, status, department, hired_at)
       VALUES ($1, $2, $3, 'L1', 'Observer', 'active', $4, NOW())
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, role = EXCLUDED.role, department = EXCLUDED.department`,
      [hireReq.agent_id, hireReq.agent_name, hireReq.agent_role, hireReq.department]
    );

    await db.query(
      `UPDATE hire_requests SET status = 'executed', executed_at = NOW() WHERE id = $1`,
      [id]
    );

    return NextResponse.json({ ok: true, data: { status: "executed", agent_id: hireReq.agent_id } });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    await db.query(
      `UPDATE hire_requests SET status = 'pending', decided_at = NULL, decided_by = NULL WHERE id = $1`,
      [id]
    );
    return NextResponse.json({ error: `Provisionamento falhou: ${message}` }, { status: 500 });
  }
}
