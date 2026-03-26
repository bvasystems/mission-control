PRD — Virtual Office Canvas for Mission Control

1. Visão geral

Transformar o Canvas atual do Mission Control em um escritório virtual interativo estilo Gather, rodando dentro do app Next.js, com foco em operação visual, navegação por contexto e visibilidade do estado dos agentes/projetos.

A ideia não é criar um “joguinho”.
É criar uma interface operacional espacial onde o usuário navega por um escritório 2D e interage com áreas, agentes e painéis reais do sistema.

───

2. Objetivo do produto

Criar uma experiência onde João possa:

• visualizar agentes e squads como entidades no espaço
• abrir painéis contextuais por área do escritório
• acompanhar projetos, riscos, crons e incidentes de forma visual
• usar o escritório como camada de navegação do Mission Control

───

3. Problema

Hoje o Mission Control é funcional, mas ainda é uma UI tradicional de dashboard/cards/tabelas.

Limitações atuais

• baixa sensação de presença operacional
• navegação pouco memorável
• pouca “espacialização” da operação
• Canvas atual fraco e sem valor real

Oportunidade

Usar um escritório virtual 2D para:

• aumentar legibilidade
• centralizar contexto
• tornar a operação mais intuitiva e mais “viva”

───

4. Objetivos

Objetivos principais

1. Criar uma página /canvas ou /office dentro do Mission Control
2. Exibir um escritório 2D navegável
3. Tornar agentes, salas e painéis interativos
4. Integrar com dados reais do Mission Control

Objetivos secundários

1. Aumentar percepção de controle operacional
2. Virar camada visual premium do sistema
3. Servir como base futura para presença realtime

───

5. Não objetivos

Nesta fase, não é prioridade:

• áudio/vídeo por proximidade
• multiplayer completo tipo Gather
• chat interno em tempo real
• editor de mapa dentro do produto
• IA autônoma movendo avatares de forma complexa

───

6. Escopo da Fase 1

Fase 1 — “Fake Gather útil”

Entrega de um escritório 2D interativo, sem multiplayer real.

Inclui

• mapa 2D renderizado no frontend
• avatar do usuário
• avatares/entidades dos agentes
• hotspots clicáveis
• navegação visual entre áreas
• painéis contextuais conectados às APIs reais
• estados visuais dos agentes e projetos

Não inclui

• áudio/vídeo
• múltiplos usuários simultâneos andando juntos
• chat proximity
• sincronização de posição entre clientes

───

7. Escopo da Fase 2

Fase 2 — presença e movimento real

• movimentação com teclado
• colisão
• zonas de interação
• câmera seguindo avatar
• transição entre áreas/salas
• presença em tempo real opcional

───

8. Escopo da Fase 3

Fase 3 — Gather-like avançado

• presença multiusuário
• estados sincronizados
• posicionamento ao vivo
• eventos compartilhados
• eventual áudio/vídeo por proximidade

───

9. Usuários

Usuário principal

• João

Usuários secundários

• operadores/agentes internos
• bots e painéis automatizados como entidades visuais

───

10. Casos de uso

1. João abre o escritório e vê o estado geral da operação
2. João clica na mesa do Jota e vê status/resumo/ações
3. João entra na sala de sprint e vê backlog/projetos
4. João entra na war room e vê incidentes/riscos
5. João vai até o painel e abre metrics, crons ou memory graph
6. João usa o escritório como “launcher visual” do Mission Control

───

11. Experiência esperada

Ao abrir a página, o usuário deve sentir que está entrando num:

• cockpit
• centro de comando
• escritório vivo

A navegação deve parecer:

• fluida
• limpa
• responsiva
• útil

Não pode parecer:

• demo vazia
• gimmick
• skin em cima de dados desconectados

───

12. Requisitos funcionais

12.1 Página do escritório

• rota dedicada no Next.js
• carregamento rápido
• compatível com desktop em primeiro lugar

12.2 Mapa 2D
• renderizar mapa em tile/grid ou cena livre
• suportar camadas visuais
• suportar objetos interativos

12.3 Avatares/entidades

O sistema deve renderizar:

• João
• Jota
• Caio
• Letícia
• Clara (se aplicável)
• objetos como painéis/quadros/terminais

Cada entidade deve ter:

• nome
• status
• posição
• tipo
• ação ao clicar

12.4 Hotspots

Áreas clicáveis do escritório devem abrir painéis do MC.

Exemplos:

• mesa do Jota → detalhe do agente
• sprint room → projetos
• deploy room → crons/deploy
• war room → incidentes
• metrics wall → dashboards

12.5 Integração com dados reais

Consumir dados reais de endpoints existentes, como:

• /api/dashboard/projects
• /api/dashboard/agents
• /api/dashboard/crons
• /api/dashboard/incidents
• /api/dashboard/stats

12.6 Painéis contextuais

Ao clicar num hotspot ou entidade:

• abrir drawer/modal/side panel
• mostrar dados resumidos
• permitir navegação pro módulo completo

12.7 Estados visuais

Projetos e agentes devem refletir estado real.

Exemplos:

• ativo → verde
• risco → amarelo
• bloqueado/incidente → vermelho
• idle → cinza

───

13. Requisitos não funcionais

• Desktop-first
• Bom desempenho em browser moderno
• Tempo inicial de carregamento aceitável
• Sem travar a UI principal
• Arquitetura extensível
• Visual consistente com Mission Control

───

14. Arquitetura recomendada

Frontend

• Next.js
• Phaser.js embutido em um client component

Mapa

• Editor: Tiled
• Assets: tileset de escritório
• Formato inicial: JSON exportado

Estado

• React state + hooks
• opcional: Zustand para estado local da cena

Dados

• fetch das APIs do Mission Control
• polling inicial ou SWR/React Query

Futuro realtime

• WebSocket ou Supabase Realtime

───

15. Recomendação técnica

Stack sugerida

• Next.js app route
• Phaser 3
• Tiled map JSON
• Zustand
• SWR
• Tailwind para wrappers/UI externa

Estrutura sugerida

src/app/office/page.tsx
src/features/office/
components/
engine/
hooks/
data/
config/
assets/

───

16. Layout sugerido do escritório

Ambientes

1. Lobby / visão geral
2. Mesa do João
3. Mesa do Jota
4. Mesa do Caio
5. Mesa da Letícia
6. Sprint room
7. War room
8. Metrics wall
9. Deploy/infra room

Objetos interativos

• mesas
• painéis
• monitor de incidentes
• quadro de sprint
• terminal de deploy
• tela de agents
• tela de crons

───

17. Modelo visual de entidades

Agentes

Campos mínimos:

• id
• name
• role
• status
• x
• y
• currentProject
• online

Projetos

Campos mínimos:

• project_key
• name
• status
• risk
• progress_pct

Hotspots

Campos mínimos:

• id
• label
• x
• y
• width
• height
• actionType
• actionTarget

───

18. Fluxo de interação

Exemplo 1 — agente

1. usuário clica no avatar do Jota
2. abre side panel
3. side panel mostra:

• status atual
• últimas ações
• projetos relacionados
• botão “abrir detalhe”

Exemplo 2 — sprint room

1. usuário entra/clica na sala
2. abre painel de projetos
3. lista top prioridades
4. link para /projects

Exemplo 3 — war room

1. usuário entra/clica
2. abre visão de incidentes
3. destaca bloqueios e riscos

───

19. Critérios de sucesso

A feature será considerada bem-sucedida se:

1. o escritório abrir com estabilidade no browser
2. o usuário conseguir navegar/interagir sem confusão
3. os hotspots abrirem dados reais do Mission Control
4. a experiência for claramente superior ao canvas atual
5. o escritório servir como interface útil, não só decorativa

───

20. Critérios de aceite da Fase 1

• existe rota funcional /office ou /canvas
• mapa do escritório renderiza corretamente
• pelo menos 5 hotspots funcionam
• pelo menos 3 agentes aparecem como entidades
• os dados de projetos/agentes/incidentes vêm das APIs reais
• abrir hotspot mostra painel útil
• UI responsiva em desktop
• visual alinhado com o branding do MC

───

21. Riscos

Risco 1 — feature virar só cosmética

Mitigação: obrigar integração com APIs reais

Risco 2 — escopo virar Gather completo cedo demais

Mitigação: separar fases com rigor

Risco 3 — performance ruim

Mitigação: manter Fase 1 simples, sem realtime pesado

Risco 4 — excesso de complexidade visual

Mitigação: começar com mapa pequeno e poucas áreas

───

22. Roadmap sugerido

Sprint 1

• definir rota
• integrar Phaser
• montar cena básica
• desenhar mapa simples
• adicionar hotspots

Sprint 2

• integrar dados reais
• side panels
• estados visuais
• polimento de navegação

Sprint 3

• movimentação
• colisão
• câmera
• transições

Sprint 4

• presença realtime
• sincronização de entidades
• eventos visuais

───
