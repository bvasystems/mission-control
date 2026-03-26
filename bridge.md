  GNU nano 8.1                                                                       .openclaw/workspace/docs/agent-bridge-api.md                                                                                  
# Agent Bridge API

Bridge HTTP para permitir que o Mission Control (Vercel) fale com agentes do OpenClaw (VPS) **sem passar por Telegram ou Discord**.

## Status
- Serviço: **ativo**
- Deploy: **systemd** na VPS
- Domínio: **https://bridge.axiushub.online**
- Porta local: `8788`
- Auth: header `x-bridge-token`

## Arquitetura
```txt
Mission Control (Vercel)
  -> Agent Bridge API (VPS)
  -> OpenClaw CLI local/runtime (VPS)
```

## Implementação atual
A bridge usa o próprio CLI do OpenClaw localmente na VPS:
- lista agentes pelo store local em `~/.openclaw/agents/`
- envia comandos com `openclaw agent --agent <id> --message <text> --json`
- lê histórico resumido do último arquivo `sessions/*.jsonl`
- persiste dispatches em `~/.openclaw/agent-bridge-dispatches/`

## Segurança
- O token fica em: `/root/.openclaw/workspace/agent-bridge/.env`
- **Não** chamar a bridge direto do browser do usuário.
- O ideal é: browser -> API route do Mission Control -> bridge

## Endpoints

### `GET /health`
Sem auth obrigatória.

**Exemplo:**
```bash
curl https://bridge.axiushub.online/health
```

**Resposta:**
```json
{
  "ok": true,
  "service": "agent-bridge"
}
```

---

### `GET /agents`
Lista agentes disponíveis.

**Headers:**
```http
x-bridge-token: <TOKEN>
```

**Exemplo:**
```bash
curl -H "x-bridge-token: $TOKEN" \
  https://bridge.axiushub.online/agents
```

**Resposta:**
```json
{
  "ok": true,
  "data": [
    {
      "id": "caio",
      "name": "caio",
      "role": "caio",
      "status": "online",
      "lastSeenAt": "2026-03-19T18:27:42.731Z",
      "latestSessionFile": "boot-2026-03-01_17-32-43-693-8d88f226.jsonl"
    }
  ]
}
```

---

### `GET /agents/:id/history?limit=20`
Lê histórico resumido do último session file do agente.

**Exemplo:**
```bash
curl -H "x-bridge-token: $TOKEN" \
  "https://bridge.axiushub.online/agents/caio/history?limit=10"
```

**Resposta:**
```json
{
  "ok": true,
  "data": [
    {
      "id": "...",
      "role": "assistant",
      "content": "BRIDGE_OK",
      "createdAt": "2026-03-19T18:30:49.742Z"
    }
  ]
}
```

---

### `POST /agents/:id/command`
Envia um comando para um agente do OpenClaw.

**Headers:**
```http
content-type: application/json
x-bridge-token: <TOKEN>
```

**Body:**
```json
{
  "command": "Revisar o backlog do projeto Realizza e me trazer blockers.",
  "projectKey": "PX-REALIZZA",
  "actionType": "ask_update",
  "context": {
    "source": "mission-control",
    "requestedBy": "joao"
  },
  "timeoutSeconds": 180
}
```

**Exemplo:**
```bash
curl -X POST https://bridge.axiushub.online/agents/caio/command \
  -H "x-bridge-token: $TOKEN" \
  -H "content-type: application/json" \
  -d '{
    "command":"Revisar o backlog do projeto Realizza e me trazer blockers.",
    "projectKey":"PX-REALIZZA",
    "actionType":"ask_update",
    "context":{"source":"mission-control","requestedBy":"joao"},
    "timeoutSeconds":180
  }'
```

**Resposta:**
```json
{
  "ok": true,
  "data": {
    "dispatchId": "55dbbec4-c327-4973-b1ba-2eb8a0a41523",
    "status": "done",
    "response": {
      "runId": "a11e023c-6e78-41f3-9de7-c40309eed6e0",
      "status": "ok",
      "summary": "completed",
      "result": {
        "payloads": [
          { "text": "BRIDGE_OK", "mediaUrl": null }
        ]
      }
    },
    "responsePreview": "BRIDGE_OK"
  }
}
```

> Observação: no estado atual a chamada é **síncrona**. O endpoint só responde quando o agente conclui ou falha no timeout.

---

### `GET /dispatch/:dispatchId`
Busca o registro persistido de um dispatch.

**Exemplo:**
```bash
curl -H "x-bridge-token: $TOKEN" \
  https://bridge.axiushub.online/dispatch/55dbbec4-c327-4973-b1ba-2eb8a0a41523
```

## Arquivos importantes
- Serviço: `/root/.openclaw/workspace/agent-bridge/server.mjs`
- Env/token: `/root/.openclaw/workspace/agent-bridge/.env`
- Unit file: `/etc/systemd/system/agent-bridge.service`
- Dispatch store: `/root/.openclaw/agent-bridge-dispatches/`
- Cloudflare ingress: `/etc/cloudflared/config.yml`

## Operação
```bash
systemctl status agent-bridge
systemctl restart agent-bridge
journalctl -u agent-bridge -n 100 --no-pager
```

## Limitações atuais
1. `POST /agents/:id/command` é síncrono (bom para MVP, ruim para jobs longos).
2. O histórico é lido do último `jsonl` do agente e é resumido de forma heurística.
3. O status do agente ainda é inferido, não realtime.
4. Ainda não há callback/webhook para n8n.

## Próximas melhorias recomendadas
1. Modo async com `queued/sent/done/failed`
2. Webhook/callback para n8n
3. Mapeamento mais rico de agentes (nome, role, sala, projeto)
4. Respostas resumidas/normalizadas para o Mission Control
5. Auth com allowlist e rate limit
