# Changelog

Todas as mudanças relevantes deste projeto são documentadas aqui.

O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o
versionamento segue [SemVer](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Adicionado

- Canal **Telegram** de primeira parte (Bot API): matriz de capabilities,
  adapter de envio e entrada por webhook. A verificação de origem usa
  `X-Telegram-Bot-Api-Secret-Token` em tempo constante — o Telegram não assina o
  corpo, então reaproveitar a verificação HMAC dos outros canais daria uma
  checagem que nunca falha.
- Ingestão idempotente por `update_id`, com a identidade do contato em
  `contacts.social_identity` (`telegram:<bot>:<chat>`) — nunca em
  `phone_number`, porque `chat_id` não é telefone.

### Alterado

- `docs/QUICKSTART.md`: caminho de 15 minutos, 8 variáveis, sem depender do guia
  completo.
- `.env.example` passa a abrir com a lista do mínimo necessário; nenhuma
  variável foi removida.

## [1.0.0] — 2026-07-27

Primeira versão marcada do Meridian CRM, sobre a base herdada do Pi Native CRM.

### ⚠️ Requer atenção

- Node 22 é obrigatório para desenvolvimento. A suíte de invariantes instancia o
  cliente do Supabase, que depende do `WebSocket` global — nativo só a partir do
  22.
- Quem atualiza precisa aplicar a migração **antes** de subir a imagem nova. A
  ordem inversa deixa o app lendo um schema que ainda não existe, e o sintoma é
  uma tela de erro sem relação óbvia com a migração.

### Adicionado

- Multi-tenancy com RLS em toda tabela tenant-aware, isolamento resolvido por
  `fn_user_org_ids()` e testado no CI contra um Postgres descartável.
- Plataforma base: autenticação, RBAC de quatro papéis, audit log append-only e
  onboarding de organização.
- Atendimento por WhatsApp: inbox em tempo real, mídia em Storage, janela de
  envio e detecção de STOP.
- Agentes com RAG por organização, orçamento por organização e handoff auditado
  para humano.
- LGPD: exportação e redação por worker, anonimização em cascata e auditoria de
  consentimento.
- Self-host: `baseline.sql` auto-curativo aplicável em install e update, scripts
  de atualização e backup.
