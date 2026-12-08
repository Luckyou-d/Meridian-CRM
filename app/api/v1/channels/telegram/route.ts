/**
 * POST/GET/DELETE /api/v1/channels/telegram — o canal Telegram da organização.
 *
 * ─── Por que existe uma rota própria ────────────────────────────────────────
 *
 * O caminho de ENTRADA do Telegram já é genérico (`/api/v1/webhooks/channel/[token]`,
 * que não nomeia provider). O que faltava era o caminho de SAÍDA da configuração:
 * criar a linha em `channel_sessions`, cifrar o segredo e registrar o webhook no
 * Bot API. Sem ele, o canal existia no código e não existia no produto —
 * `channel_sessions` tem coluna cifrada, então nem SQL manual resolvia.
 *
 * ─── Por que as três ações numa rota só ─────────────────────────────────────
 *
 * Conectar, ler estado e desconectar são a mesma pergunta ("qual é o estado deste
 * canal?") em três verbos. Separá-las em três arquivos espalharia a resolução de
 * organização e o guard de papel por três lugares, e é exatamente esse tipo de
 * dispersão que deixa uma delas sem guard.
 */
import { randomUUID } from "node:crypto";

import { z } from "zod";

import { fail, ok } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/require-role";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { checkRateLimit } from "@/lib/ai/dispatcher/rate-limit";
import { connectTelegram, disconnectTelegram, readTelegramSession, TelegramConnectError } from "@/lib/channels/telegram/connect";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const headers = { "Cache-Control": "no-store" };
const REQUEST_ID = () => randomUUID();

const connectSchema = z
  .object({
    nome_do_canal: z.string().trim().min(1).max(60).optional(),
  })
  .strict();

function failure(error: unknown, requestId: string) {
  if (error instanceof TelegramConnectError) {
    return fail("channel_error", error.message, error.status, { requestId, headers });
  }
  return fail("internal_error", "Não foi possível concluir a operação do canal.", 500, {
    requestId,
    headers,
  });
}

export async function GET() {
  const requestId = REQUEST_ID();
  const auth = await requireRole("admin", { requestId, resource: "telegram_channel" });
  if (!auth.ok) return auth.response;
  try {
    const estado = await readTelegramSession(createAdminClient(), auth.org.orgId);
    return ok(estado, { requestId, headers });
  } catch (error) {
    return failure(error, requestId);
  }
}

export async function POST(req: Request) {
  const requestId = REQUEST_ID();
  const support = await requireSupportWrite();
  if (support) return support;
  const auth = await requireRole("admin", { requestId, resource: "telegram_channel" });
  if (!auth.ok) return auth.response;

  const parsed = connectSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return fail("validation_error", "Confira os dados da conexão.", 400, { requestId, headers });
  }

  // Conectar dispara duas chamadas externas e cria uma linha com segredo. Um
  // laço de cliques no botão geraria sessões concorrentes, e a segunda dobraria
  // todo evento recebido.
  const limit = await checkRateLimit(`telegram-connect:${auth.org.orgId}`, 10, 60);
  if (!limit.allowed) {
    return fail("rate_limited", "Aguarde um minuto antes de tentar novamente.", 429, {
      requestId,
      headers: { ...headers, "Retry-After": "60" },
    });
  }

  try {
    const resultado = await connectTelegram(createAdminClient(), {
      organizationId: auth.org.orgId,
      appUrl: env.NEXT_PUBLIC_APP_URL,
      nomeDoCanal: parsed.data.nome_do_canal ?? null,
    });
    void audit({
      action: "channel.telegram_connected",
      organizationId: auth.org.orgId,
      actorUserId: auth.user.id,
      resourceType: "channel_sessions",
      resourceId: resultado.channel_id,
      requestId,
      metadata: {
        already_connected: resultado.already_connected,
        webhook_url: resultado.webhook_url,
      },
    });
    return ok(resultado, { requestId, headers });
  } catch (error) {
    return failure(error, requestId);
  }
}

export async function DELETE() {
  const requestId = REQUEST_ID();
  const support = await requireSupportWrite();
  if (support) return support;
  const auth = await requireRole("admin", { requestId, resource: "telegram_channel" });
  if (!auth.ok) return auth.response;
  try {
    const resultado = await disconnectTelegram(createAdminClient(), auth.org.orgId);
    if (resultado.removed) {
      void audit({
        action: "channel.telegram_disconnected",
        organizationId: auth.org.orgId,
        actorUserId: auth.user.id,
        resourceType: "channel_sessions",
        requestId,
      });
    }
    return ok(resultado, { requestId, headers });
  } catch (error) {
    return failure(error, requestId);
  }
}
