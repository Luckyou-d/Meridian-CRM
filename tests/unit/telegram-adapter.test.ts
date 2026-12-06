import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { capabilitiesOf, transportaMensagem } from "@/lib/channels/capabilities";
import { getAdapter } from "@/lib/channels";
import { telegramAdapter } from "@/lib/channels/telegram/adapter";
import { telegramCredentials } from "@/lib/channels/telegram/env";

/**
 * O Telegram como canal de MENSAGEM do seam — o que ele responde sem rede.
 *
 * O que este arquivo NÃO prova: que o Bot API aceita o envio. Isso exige token
 * real e é integração, não unitário. Aqui se prova o que quebra em silêncio:
 * credencial malformada virando "configurado", e o endereço saindo do telefone.
 */

const TOKEN_VALIDO = "8123456789:AAFakeTokenForTestsOnly_1234567890abc";

beforeEach(() => {
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("telegramCredentials", () => {
  it("sem env é null (não configurado)", () => {
    expect(telegramCredentials()).toBeNull();
  });

  it("token truncado ou com placeholder é null, não 'tenta assim mesmo'", () => {
    for (const lixo of ["", "   ", "8123456789", "8123456789:", ":abc", "SEU_TOKEN_AQUI", "8123456789:curto"]) {
      vi.stubEnv("TELEGRAM_BOT_TOKEN", lixo);
      expect(telegramCredentials(), `aceitou ${JSON.stringify(lixo)}`).toBeNull();
    }
  });

  it("token no formato do BotFather expõe o bot id como sessionRef", () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", TOKEN_VALIDO);
    expect(telegramCredentials()).toEqual({ botId: "8123456789", token: TOKEN_VALIDO });
  });
});

describe("telegramAdapter", () => {
  it("isConfigured espelha a credencial", () => {
    expect(telegramAdapter.isConfigured()).toBe(false);
    vi.stubEnv("TELEGRAM_BOT_TOKEN", TOKEN_VALIDO);
    expect(telegramAdapter.isConfigured()).toBe(true);
  });

  it("conversa privada NÃO vira destinatário por telefone", () => {
    // O Telegram não aceita telefone como endereço. Devolver o número aqui
    // criaria um destinatário que a API recusa, e a mensagem ficaria "enviada"
    // no CRM sem ter saído.
    expect(
      telegramAdapter.resolveRecipient({
        isGroup: false,
        groupChatId: null,
        phoneNumber: "+5511987654321",
        waIdentity: "phone:+5511987654321",
      }),
    ).toBe("provider-thread");
  });

  it("grupo usa o chat id estável", () => {
    expect(
      telegramAdapter.resolveRecipient({
        isGroup: true,
        groupChatId: "-1001234567890",
        phoneNumber: null,
        waIdentity: null,
      }),
    ).toBe("-1001234567890");
  });

  it("grupo sem chat id não inventa endereço", () => {
    expect(
      telegramAdapter.resolveRecipient({
        isGroup: true,
        groupChatId: null,
        phoneNumber: null,
        waIdentity: null,
      }),
    ).toBeNull();
  });

  it("send sem credencial é noop (externalId null), não erro", () => {
    return expect(
      telegramAdapter.send({
        organizationId: "00000000-0000-0000-0000-000000000000",
        sessionRef: "8123456789",
        to: "provider-thread",
        providerConversationId: "555000111",
        kind: "text",
        body: "oi",
      }),
    ).resolves.toEqual({ externalId: null });
  });

  it("send de mídia é recusado explicitamente nesta fatia", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", TOKEN_VALIDO);
    await expect(
      telegramAdapter.send({
        organizationId: "00000000-0000-0000-0000-000000000000",
        sessionRef: "8123456789",
        to: "provider-thread",
        providerConversationId: "555000111",
        kind: "image",
        body: "legenda",
      }),
    ).rejects.toThrow(/telegram_unsupported_kind/);
  });

  it("send sem chat id conhecido não chuta destinatário", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", TOKEN_VALIDO);
    await expect(
      telegramAdapter.send({
        organizationId: "00000000-0000-0000-0000-000000000000",
        sessionRef: "8123456789",
        to: "provider-thread",
        providerConversationId: null,
        kind: "text",
        body: "oi",
      }),
    ).rejects.toThrow(/telegram_missing_chat_id/);
  });

  it("os códigos carregam o nome do provider (quem chama não pergunta qual é)", () => {
    expect(telegramAdapter.codes).toEqual({
      notConfigured: "telegram_not_configured",
      sendFailed: "telegram_error",
      unknownError: "telegram_unknown",
    });
  });
});

describe("Telegram no registro do seam", () => {
  it("é resolvido por getAdapter como qualquer outro canal", () => {
    expect(getAdapter("telegram")).toBe(telegramAdapter);
  });

  it("é canal de mensagem e declara a matriz completa", () => {
    expect(transportaMensagem("telegram")).toBe(true);
    const caps = capabilitiesOf("telegram");
    // Sem janela e sem template: é o primeiro canal do repo com essa combinação
    // e sem risco de banimento.
    expect(caps.freeformOutsideWindow).toBe(true);
    expect(caps.requiresTemplates).toBe(false);
    expect(caps.banRisk).toBe(false);
    // O limite de taxa é da plataforma, não escolha nossa.
    expect(caps.minIntervalMs).toBe(1000);
    expect(caps.voiceNote).toBe("opus-only");
    // `limited` e não `full`: a plataforma suporta grupo, a nossa ingestão
    // ainda não — e a matriz descreve o que o produto faz, não o que a API
    // aceita. Declarar `full` faria a tela oferecer grupo que o ingest recusa.
    expect(caps.groups).toBe("limited");
    expect(caps.costPerMessage).toBe(false);
  });
});
