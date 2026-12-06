import { describe, expect, it } from "vitest";

import {
  acceptsInboundWebhook,
  handleInboundWebhook,
  verifyInboundWebhookSignature,
} from "@/lib/channels/inbound";
import { telegramExternalId, telegramIdentity } from "@/lib/channels/telegram/ingest";
import { TELEGRAM_SECRET_HEADER, verifyTelegramSecret } from "@/lib/channels/telegram/webhook";

/**
 * A entrada do Telegram no seam, sem rede e sem banco.
 *
 * O que este arquivo protege: o canal novo NÃO pode afrouxar a autenticação de
 * entrada. A tentação é reaproveitar a verificação do parceiro (HMAC do corpo)
 * — e ela daria uma checagem que nunca falha, porque o Telegram não assina o
 * corpo. Quem forjar o header passaria.
 */

const SEGREDO = "segredo-de-webhook-com-32-chars!!";

function headers(extra: Record<string, string> = {}): Headers {
  return new Headers(extra);
}

describe("verifyTelegramSecret", () => {
  it("aceita quando o header é exatamente o segredo", () => {
    expect(verifyTelegramSecret(SEGREDO, SEGREDO)).toBe(true);
  });

  it("recusa header ausente ou vazio", () => {
    expect(verifyTelegramSecret(null, SEGREDO)).toBe(false);
    expect(verifyTelegramSecret(undefined, SEGREDO)).toBe(false);
    expect(verifyTelegramSecret("", SEGREDO)).toBe(false);
  });

  it("recusa segredo ausente", () => {
    expect(verifyTelegramSecret(SEGREDO, null)).toBe(false);
  });

  it("recusa por prefixo — a comparação não é 'startsWith'", () => {
    expect(verifyTelegramSecret(SEGREDO.slice(0, 10), SEGREDO)).toBe(false);
    expect(verifyTelegramSecret(`${SEGREDO}x`, SEGREDO)).toBe(false);
  });

  it("recusa tamanho diferente sem lançar (timingSafeEqual lança nesse caso)", () => {
    expect(() => verifyTelegramSecret("curto", SEGREDO)).not.toThrow();
    expect(verifyTelegramSecret("curto", SEGREDO)).toBe(false);
  });
});

describe("acceptsInboundWebhook", () => {
  it("aceita os três canais que entram por webhook", () => {
    expect(acceptsInboundWebhook("zernio")).toBe(true);
    expect(acceptsInboundWebhook("zernio_social")).toBe(true);
    expect(acceptsInboundWebhook("telegram")).toBe(true);
  });

  it("recusa canal que não entra por aqui", () => {
    expect(acceptsInboundWebhook("waha")).toBe(false);
    expect(acceptsInboundWebhook("meta_cloud")).toBe(false);
    expect(acceptsInboundWebhook("wacalls")).toBe(false);
  });
});

describe("verifyInboundWebhookSignature — telegram", () => {
  const corpo = JSON.stringify({ update_id: 1 });

  it("aceita o secret_token correto no header do Telegram", () => {
    expect(
      verifyInboundWebhookSignature("telegram", corpo, headers({ [TELEGRAM_SECRET_HEADER]: SEGREDO }), SEGREDO),
    ).toBe(true);
  });

  it("recusa header de assinatura do parceiro — o esquema não é HMAC", () => {
    // Se a verificação do parceiro fosse reaproveitada, este caso passaria a
    // devolver `true` e o canal ficaria aberto.
    expect(
      verifyInboundWebhookSignature("telegram", corpo, headers({ "x-zernio-signature": SEGREDO }), SEGREDO),
    ).toBe(false);
  });

  it("recusa segredo curto demais (placeholder ou lixo de decrypt)", () => {
    const curto = "curto";
    expect(
      verifyInboundWebhookSignature("telegram", corpo, headers({ [TELEGRAM_SECRET_HEADER]: curto }), curto),
    ).toBe(false);
  });

  it("recusa segredo ausente", () => {
    expect(
      verifyInboundWebhookSignature("telegram", corpo, headers({ [TELEGRAM_SECRET_HEADER]: SEGREDO }), null),
    ).toBe(false);
  });
});

describe("handleInboundWebhook — telegram fail-closed", () => {
  const sessao = { id: "s-1", organization_id: "o-1", provider: "telegram" };
  const admin = {} as never;

  it("sem segredo recusa com unauthorized (não 200 silencioso)", async () => {
    const desfecho = await handleInboundWebhook(admin, {
      session: sessao,
      rawBody: "{}",
      headers: headers(),
      secret: null,
    });
    expect(desfecho).toEqual({
      ok: false,
      code: "unauthorized",
      message: "webhook_secret_unavailable",
    });
  });

  it("header errado recusa com unauthorized", async () => {
    const desfecho = await handleInboundWebhook(admin, {
      session: sessao,
      rawBody: "{}",
      headers: headers({ [TELEGRAM_SECRET_HEADER]: "outro-segredo-de-32-caracteres!!" }),
      secret: SEGREDO,
    });
    expect(desfecho).toMatchObject({ ok: false, code: "unauthorized", message: "bad_secret" });
  });

  it("JSON inválido é recusado como invalid_json, distinto de contrato violado", async () => {
    const desfecho = await handleInboundWebhook(admin, {
      session: sessao,
      rawBody: "{nao-e-json",
      headers: headers({ [TELEGRAM_SECRET_HEADER]: SEGREDO }),
      secret: SEGREDO,
    });
    expect(desfecho).toMatchObject({ ok: false, code: "invalid_json" });
  });

  it("payload fora do contrato nomeia os campos", async () => {
    const desfecho = await handleInboundWebhook(admin, {
      session: sessao,
      rawBody: JSON.stringify({ message: {} }),
      headers: headers({ [TELEGRAM_SECRET_HEADER]: SEGREDO }),
      secret: SEGREDO,
    });
    expect(desfecho).toMatchObject({ ok: false, code: "contrato_violado" });
    if (!desfecho.ok) expect(desfecho.message).toContain("update_id");
  });

  it("update sem mensagem de texto responde 200 'ignored' para parar a reentrega", async () => {
    const desfecho = await handleInboundWebhook(admin, {
      session: sessao,
      rawBody: JSON.stringify({ update_id: 5, edited_message: { message_id: 1, date: 2, chat: { id: 3, type: "private" } } }),
      headers: headers({ [TELEGRAM_SECRET_HEADER]: SEGREDO }),
      secret: SEGREDO,
    });
    expect(desfecho).toEqual({ ok: true, body: { status: "ignored", reason: "evento_sem_interesse" } });
  });
});

describe("chaves de idempotência do Telegram", () => {
  it("a identidade do contato carrega o bot", () => {
    // Dois bots diferentes com o mesmo chat_id são contatos diferentes: o
    // chat_id só é único DENTRO de um bot.
    expect(telegramIdentity("111", "555")).toBe("telegram:111:555");
    expect(telegramIdentity("222", "555")).not.toBe(telegramIdentity("111", "555"));
  });

  it("a chave da mensagem é o update_id, não o message_id", () => {
    // `message_id` é por chat e se repete entre chats distintos — usá-lo
    // colidiria duas conversas no índice único de (organization_id, external_id).
    expect(telegramExternalId("111", 900001)).toBe("telegram:111:900001");
    expect(telegramExternalId("111", 900002)).not.toBe(telegramExternalId("111", 900001));
  });
});
