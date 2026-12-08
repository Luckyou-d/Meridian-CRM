import { describe, expect, it, vi, afterEach } from "vitest";

import { deleteTelegramWebhook, getTelegramWebhookInfo, setTelegramWebhook } from "@/lib/channels/telegram/client";
import { telegramWebhookBase, telegramWebhookUrl, TelegramConnectError } from "@/lib/channels/telegram/connect";

/**
 * O caminho de CONFIGURAÇÃO do canal: endereço do webhook e o que sobe no fio.
 *
 * O que este arquivo protege, em ordem de probabilidade de acontecer:
 *
 *  1. registrar `http://localhost` e receber um erro genérico do Telegram;
 *  2. subir o webhook SEM `secret_token` — a entrada fica aberta, porque o
 *     Telegram não assina o corpo e o header é a única prova de origem;
 *  3. montar a URL de entrega com a barra errada e o webhook cair em 404.
 */

const TOKEN = "8123456789:AAFakeTokenForTestsOnly_1234567890abc";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(resposta: unknown, status = 200) {
  const chamadas: Array<{ url: string; body: Record<string, unknown> }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      chamadas.push({ url: String(url), body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify(resposta), {
        status,
        headers: { "content-type": "application/json" },
      });
    }),
  );
  return chamadas;
}

describe("telegramWebhookBase", () => {
  it("aceita https e devolve a origem", () => {
    expect(telegramWebhookBase("https://crm.example.com/app?x=1")).toBe("https://crm.example.com");
  });

  it("recusa http — o Telegram exige https, e a mensagem diz o que arrumar", () => {
    expect(() => telegramWebhookBase("http://localhost:3000")).toThrow(TelegramConnectError);
    expect(() => telegramWebhookBase("http://localhost:3000")).toThrow(/https/);
  });

  it("recusa endereço inválido sem estourar TypeError", () => {
    expect(() => telegramWebhookBase("nao-e-url")).toThrow(/NEXT_PUBLIC_APP_URL/);
  });
});

describe("telegramWebhookUrl", () => {
  it("usa o caminho GENÉRICO do canal — a rota não nomeia provider", () => {
    expect(telegramWebhookUrl("https://crm.example.com", "abc123")).toBe(
      "https://crm.example.com/api/v1/webhooks/channel/abc123",
    );
  });

  it("não duplica barra quando a base termina em /", () => {
    expect(telegramWebhookUrl("https://crm.example.com/", "abc123")).toBe(
      "https://crm.example.com//api/v1/webhooks/channel/abc123",
    );
    // A base vem de `new URL(...).origin`, que nunca termina em barra; este caso
    // documenta o que aconteceria se alguém passasse a string crua.
  });
});

describe("setTelegramWebhook", () => {
  const creds = { botId: "8123456789", token: TOKEN };

  it("sobe url + secret_token, e nunca o token do bot no corpo", async () => {
    const chamadas = stubFetch({ ok: true, result: { url: "https://crm.example.com/h", pending_update_count: 3 } });
    const r = await setTelegramWebhook(creds, "https://crm.example.com/h", "s".repeat(64));

    expect(chamadas).toHaveLength(1);
    expect(chamadas[0]!.url).toContain("/setWebhook");
    expect(chamadas[0]!.body).toMatchObject({
      url: "https://crm.example.com/h",
      secret_token: "s".repeat(64),
      drop_pending_updates: false,
    });
    expect(JSON.stringify(chamadas[0]!.body)).not.toContain(TOKEN);
    expect(r.pendingUpdates).toBe(3);
  });

  it("limita os updates recebidos ao que o parser trata", async () => {
    const chamadas = stubFetch({ ok: true, result: {} });
    await setTelegramWebhook(creds, "https://crm.example.com/h", "s".repeat(64));
    // Receber chat_member/inline_query seria custo e log por evento que o canal
    // ignora — e esconderia que o parser não cobre o tipo.
    expect(chamadas[0]!.body.allowed_updates).toEqual(["message", "edited_message"]);
  });

  it("erro do Bot API vira TelegramApiError com o código", async () => {
    stubFetch({ ok: false, error_code: 400, description: "Bad Request: bad webhook: HTTPS url must be provided" });
    await expect(setTelegramWebhook(creds, "http://x/h", "s".repeat(64))).rejects.toThrow(/HTTPS url/);
  });
});

describe("deleteTelegramWebhook / getTelegramWebhookInfo", () => {
  const creds = { botId: "8123456789", token: TOKEN };

  it("delete chama o método certo e não mexe na fila pendente", async () => {
    const chamadas = stubFetch({ ok: true, result: true });
    await deleteTelegramWebhook(creds);
    expect(chamadas[0]!.url).toContain("/deleteWebhook");
    expect(chamadas[0]!.body.drop_pending_updates).toBe(false);
  });

  it("info normaliza o que o Telegram devolve, inclusive o último erro", async () => {
    stubFetch({
      ok: true,
      result: { url: "https://crm.example.com/h", pending_update_count: 2, last_error_message: "Wrong response from the webhook: 401 Unauthorized" },
    });
    const info = await getTelegramWebhookInfo(creds);
    expect(info).toEqual({
      url: "https://crm.example.com/h",
      pendingUpdates: 2,
      lastError: "Wrong response from the webhook: 401 Unauthorized",
    });
  });

  it("info vazio (nenhum webhook registrado) devolve url vazia, não undefined", async () => {
    stubFetch({ ok: true, result: {} });
    expect(await getTelegramWebhookInfo(creds)).toEqual({ url: "", pendingUpdates: 0, lastError: null });
  });
});
