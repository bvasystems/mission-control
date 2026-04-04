/**
 * POST /api/office/sofia-chat
 *
 * Chat inteligente com a Sofia (RH). Ela interpreta o pedido de João,
 * faz perguntas de acompanhamento se precisar, e executa ações reais:
 *   - Abrir hire_request (criação de agente)
 *   - Criar squad
 *   - Avaliar/promover agente
 *   - Dar status do time
 *
 * Fluxo:
 *   1. João manda mensagem no chat do Office (sala de RH / clica na Sofia)
 *   2. Este endpoint manda para o agente rh-agent via bridge com contexto estruturado
 *   3. Interpreta a resposta: se contiver JSON de ação, executa a ação
 *   4. Retorna a resposta em linguagem natural + resultado da ação
 */

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const BRIDGE_URL = process.env.BRIDGE_URL || "http://localhost:8788";
const BRIDGE_TOKEN = process.env.BRIDGE_TOKEN || "";
const MC_TOKEN = process.env.MC_API_TOKEN || "";
const MC_INTERNAL_URL = process.env.MC_INTERNAL_URL || "http://localhost:3000";

// ── Helpers ──────────────────────────────────────────────────────────────────

function normalizeName(name: string): string {
  return name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

async function getTeamContext(): Promise<string> {
  try {
    const [agentsResult, squadsResult] = await Promise.all([
      db.query(`SELECT id, name, role, level, department, status FROM agents_status ORDER BY department, name`),
      db.query(`SELECT name, objetivo, status, lider FROM squads_v2 ORDER BY created_at DESC LIMIT 10`),
    ]);
    const agents = agentsResult.rows.map((a) =>
      `- ${a.name} (${a.id}) | ${a.role} | ${a.department} | ${a.level} | ${a.status}`
    ).join("\n");
    const squads = squadsResult.rows.map((s) =>
      `- Squad "${s.name}": ${s.objetivo} [${s.status}]`
    ).join("\n");
    return `EQUIPE ATUAL:\n${agents || "(vazia)"}\n\nSQUADS RECENTES:\n${squads || "(nenhum)"}`;
  } catch {
    return "EQUIPE: (erro ao carregar)";
  }
}

async function callSofia(userMessage: string, teamContext: string): Promise<string> {
  const systemPrompt = `Você é a Sofia, responsável por RH e governança do time de agentes de João.

${teamContext}

## Sua função neste chat
Conversar com João de forma natural e executar ações de RH. Quando identificar um pedido de:
- CONTRATAR 1 agente → responda e inclua:
  \`\`\`action
  {"action": "hire", "id": "<id-sem-acento>", "name": "<Nome>", "role": "<papel>", "department": "<dept>", "justification": "<motivo>"}
  \`\`\`
- CRIAR SQUAD (com ou sem agentes novos) → responda e inclua 1 bloco create_squad que tem tudo junto:
  \`\`\`action
  {"action": "create_squad", "name": "<nome-squad>", "objetivo": "<objetivo>", "members": [{"agent_id": "<id>", "name": "<Nome>", "role": "<papel no squad>", "department": "<dept>", "is_new": true}]}
  \`\`\`
  Quando is_new=true, o sistema contrata e já adiciona ao squad automaticamente.
- STATUS DO TIME → responda com resumo em linguagem natural, sem bloco action
- AVALIAR/PROMOVER → responda com recomendação, sem executar (requer aprovação de João)

## Regras
- Departamentos válidos: diretoria, desenvolvimento, operacoes, design, rh, marketing
- IDs: apenas letras minúsculas, números e hífen (ex: dev-senior, copy-writer)
- Agentes novos começam sempre em L1
- Se faltar informação para contratar (nome, papel, depto), pergunte antes de criar o bloco action
- Tom: direto, sem enrolação, profissional mas sem ser corporativo`;

  const fullCommand = `[SOFIA-CHAT] ${userMessage}\n\n---\nSistema: ${systemPrompt}`;

  const res = await fetch(`${BRIDGE_URL}/agents/rh-agent/command`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-bridge-token": BRIDGE_TOKEN,
    },
    body: JSON.stringify({
      command: fullCommand,
      actionType: "rh_chat",
      timeoutSeconds: 90,
    }),
    signal: AbortSignal.timeout(100000),
  });

  if (!res.ok) throw new Error(`Bridge HTTP ${res.status}`);
  const data = await res.json();

  const payloads = data?.data?.response?.result?.payloads;
  if (Array.isArray(payloads) && payloads.length) {
    return payloads.map((p: { text?: string }) => p.text).filter(Boolean).join("\n");
  }
  const preview = data?.data?.responsePreview;
  if (preview) return preview;
  return "Sofia não respondeu.";
}

function parseAction(text: string): Record<string, unknown> | null {
  const match = text.match(/```action\s*([\s\S]*?)```/);
  if (!match) return null;
  try {
    return JSON.parse(match[1].trim());
  } catch {
    return null;
  }
}

function stripAction(text: string): string {
  return text.replace(/```action[\s\S]*?```/g, "").trim();
}

async function executeHire(payload: Record<string, unknown>) {
  const candidateId = String(payload.id || "").toLowerCase().replace(/[^a-z0-9-]/g, "-");
  const hireId = `hire-${Date.now()}`;
  await db.query(
    `INSERT INTO hire_requests
       (id, requested_by, leader_id, candidate_id, candidate_name, role, department, model, reason, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending')
     ON CONFLICT (id) DO NOTHING`,
    [
      hireId,
      "sofia",
      "faisca",
      candidateId,
      String(payload.name || ""),
      String(payload.role || ""),
      String(payload.department || "operacoes"),
      "anthropic/claude-sonnet-4-6",
      String(payload.justification || ""),
    ]
  );
  return { ok: true, hire_request_id: hireId, candidate_id: candidateId };
}

async function executeCreateSquad(payload: Record<string, unknown>) {
  const members = (payload.members as Array<{
    agent_id: string; name: string; role: string; department: string; is_new?: boolean;
  }>) || [];

  // 1. Contratar agentes novos
  const hiredAgents: string[] = [];
  for (const m of members) {
    if (m.is_new) {
      const candidateId = normalizeName(m.agent_id || m.name);
      const hireId = `hire-${Date.now()}-${candidateId}`;
      await db.query(
        `INSERT INTO hire_requests
           (id, requested_by, leader_id, candidate_id, candidate_name, role, department, model, reason, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending')
         ON CONFLICT (id) DO NOTHING`,
        [
          hireId, "sofia", "faisca",
          candidateId, m.name, m.role,
          m.department || "operacoes",
          "anthropic/claude-sonnet-4-6",
          `Membro de squad: ${payload.name}`,
        ]
      ).catch(() => null);
      hiredAgents.push(candidateId);
    }
  }

  // 2. Criar o squad
  const squadId = `squad-${Date.now()}`;
  await db.query(
    `INSERT INTO squads_v2 (id, name, objective, leader_id, created_by, status, created_at)
     VALUES ($1, $2, $3, 'faisca', 'sofia', 'draft', NOW())`,
    [squadId, payload.name, payload.objetivo || payload.objective || ""]
  );

  // 3. Vincular membros
  if (members.length > 0) {
    for (let i = 0; i < members.length; i++) {
      const m = members[i];
      const agentId = normalizeName(m.agent_id || m.name);
      const memberId = `sm-${Date.now()}-${i}`;
      await db.query(
        `INSERT INTO squad_members_v2 (id, squad_id, agent_id, role_in_squad, order_index, status)
         VALUES ($1, $2, $3, $4, $5, 'pending')
         ON CONFLICT DO NOTHING`,
        [memberId, squadId, agentId, m.role, i + 1]
      ).catch(() => null);
    }
  }

  return {
    ok: true,
    squad_id: squadId,
    name: payload.name,
    members_count: members.length,
    hired_agents: hiredAgents,
  };
}

// ── Handler ──────────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const token = req.headers.get("x-mc-token");
  if (token !== MC_TOKEN) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { message: string; conversationId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  if (!body.message?.trim()) {
    return NextResponse.json({ error: "message é obrigatório" }, { status: 400 });
  }

  // 1. Carregar contexto do time
  const teamContext = await getTeamContext();

  // 2. Sofia processa a mensagem
  let sofiaResponse: string;
  try {
    sofiaResponse = await callSofia(body.message.trim(), teamContext);
  } catch (err) {
    return NextResponse.json(
      { error: `Erro ao falar com Sofia: ${err instanceof Error ? err.message : String(err)}` },
      { status: 500 }
    );
  }

  // 3. Verificar se há ação a executar
  const action = parseAction(sofiaResponse);
  const cleanResponse = stripAction(sofiaResponse);
  let actionResult: Record<string, unknown> | null = null;

  if (action) {
    try {
      if (action.action === "hire") {
        actionResult = await executeHire(action);
      } else if (action.action === "create_squad") {
        actionResult = await executeCreateSquad(action);
      }
    } catch (err) {
      actionResult = { error: String(err) };
    }
  }

  return NextResponse.json({
    ok: true,
    data: {
      response: cleanResponse,
      action: action ? action.action : null,
      actionResult,
    },
  });
}
