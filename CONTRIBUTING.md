# Contribuindo com o Mission Control

Obrigado por querer contribuir com o **Mission Control**! Este guia vai te ajudar a entender o fluxo de trabalho e as regras do projeto.

## Antes de começar

1. Faça um **fork** do repositório para sua conta pessoal
2. Clone o fork localmente: `git clone https://github.com/SEU-USUARIO/mission-control.git`
3. Adicione o repositório original como remote upstream: `git remote add upstream https://github.com/bvasystems/mission-control.git`

## Fluxo de contribuição

### 1. Sincronize com o upstream

Antes de começar qualquer trabalho, garanta que seu fork está atualizado:

```bash
git checkout main
git pull upstream main
```

### 2. Crie uma branch

Nunca trabalhe diretamente na `main`. Crie uma branch com o padrão:

| Tipo | Padrão | Exemplo |
|------|--------|---------|
| Nova funcionalidade | `feat/descricao` | `feat/notificacao-whatsapp` |
| Correção de bug | `fix/descricao` | `fix/erro-login` |
| Documentação | `docs/descricao` | `docs/atualizar-readme` |
| Refatoração | `refactor/descricao` | `refactor/modulo-auth` |

```bash
git checkout -b feat/minha-feature
```

### 3. Faça commits com mensagens claras

Siga o padrão [Conventional Commits](https://www.conventionalcommits.org/):

```
feat: adiciona envio de notificação por WhatsApp
fix: corrige validação de telefone com DDD
docs: atualiza instruções de instalação no README
refactor: simplifica lógica de autenticação
```

**Regras:**
- Mensagem em português, letra minúscula, sem ponto final
- Um commit por mudança lógica (não faça um commit gigante com tudo junto)

### 4. Abra um Pull Request

1. Faça push da sua branch para o seu fork: `git push origin feat/minha-feature`
2. Vá até o repositório original no GitHub
3. Clique em **"Compare & pull request"**
4. Preencha o template do PR (vai aparecer automaticamente)
5. Aguarde a revisão

### 5. Revisão e ajustes

- Um maintainer vai revisar seu código e pode pedir ajustes
- Responda os comentários e faça as correções na mesma branch
- Todos os comentários devem ser resolvidos antes do merge
- O merge só acontece com aprovação

## O que é aceito

- Correções de bugs com descrição clara do problema e da solução
- Novas funcionalidades que foram discutidas previamente em uma Issue
- Melhorias de documentação
- Refatorações que não alteram o comportamento existente
- Testes

## O que NÃO é aceito

- Push direto na `main` (está bloqueado)
- PRs sem descrição ou contexto
- Código que quebra funcionalidades existentes sem justificativa
- Alterações de formatação/estilo sem valor funcional
- PRs que não seguem o padrão de branch e commits

## Pegando uma Issue

1. Vá na aba **Issues** e procure uma com a label `good first issue` se for sua primeira contribuição
2. Comente na issue dizendo que vai trabalhar nela
3. Espere confirmação antes de começar (evita trabalho duplicado)
4. Referencie a issue no seu PR: `Closes #123`

## Reportando bugs

Abra uma Issue com:
- Descrição clara do bug
- Passos para reproduzir
- Comportamento esperado vs. comportamento atual
- Screenshots ou logs, se possível
- Ambiente (sistema operacional, versão do Node, etc.)

## Sugerindo funcionalidades

Abra uma Issue com a label `feature` descrevendo:
- O que você quer que o sistema faça
- Por que isso é útil
- Se possível, como você imagina a implementação

## Dúvidas?

Abra uma Issue com a label `question` ou pergunte nos canais da comunidade.

---

**Lembre-se:** qualidade > velocidade. Um PR bem feito e revisado vale mais que dez PRs corridos.
