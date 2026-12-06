import { describe, expect, it } from "vitest";

import { lerEnvelopeTelegram, mensagemDeEntrada } from "@/lib/channels/telegram/envelope";

/**
 * O contrato do fio do Telegram.
 *
 * O caso que dá sentido a este arquivo: `update_id` é a chave de idempotência.
 * Um payload sem ele — ou com ele como string — viraria `undefined` no INSERT e
 * o índice único colapsaria dois eventos distintos numa linha só. O segundo
 * cliente a escrever sumiria, com carimbo de normalidade.
 */

const UPDATE_VALIDO = {
  update_id: 900001,
  message: {
    message_id: 42,
    date: 1_767_225_600,
    chat: { id: 555_000_111, type: "private" },
    from: { id: 777_000_222, is_bot: false, first_name: "Ana", last_name: "Souza" },
    text: "  Olá, queria saber do frete  ",
  },
};

const json = (v: unknown) => JSON.stringify(v);

describe("lerEnvelopeTelegram", () => {
  it("aceita um update de mensagem privada", () => {
    const leitura = lerEnvelopeTelegram(json(UPDATE_VALIDO));
    expect(leitura.ok).toBe(true);
    if (leitura.ok) expect(leitura.update.update_id).toBe(900001);
  });

  it("recusa JSON inválido sem lançar", () => {
    const leitura = lerEnvelopeTelegram("{nao-e-json");
    expect(leitura).toEqual({ ok: false, motivo: "json_invalido", campos: [] });
  });

  it("recusa raiz que não é objeto", () => {
    expect(lerEnvelopeTelegram("[]")).toMatchObject({ ok: false, motivo: "contrato_violado" });
    expect(lerEnvelopeTelegram("null")).toMatchObject({ ok: false, motivo: "contrato_violado" });
  });

  it("exige update_id — é a chave de idempotência", () => {
    const semId = { message: UPDATE_VALIDO.message };
    const leitura = lerEnvelopeTelegram(json(semId));
    expect(leitura.ok).toBe(false);
    if (!leitura.ok) expect(leitura.campos).toContain("update_id");
  });

  it("recusa update_id em string ou negativo", () => {
    for (const valor of ["900001", -1, 1.5, Number.NaN]) {
      const leitura = lerEnvelopeTelegram(json({ ...UPDATE_VALIDO, update_id: valor }));
      expect(leitura.ok, `aceitou update_id=${String(valor)}`).toBe(false);
    }
  });

  it("nomeia os campos faltantes e nunca os valores", () => {
    const semChat = { update_id: 1, message: { message_id: 2, date: 3 } };
    const leitura = lerEnvelopeTelegram(json(semChat));
    expect(leitura.ok).toBe(false);
    if (!leitura.ok) {
      expect(leitura.campos).toEqual(["message.chat"]);
      // O corpo é dado de cliente: nem o telefone nem o texto podem vazar para
      // a mensagem de erro que vai para o log.
      expect(json(leitura.campos)).not.toContain("555000111");
    }
  });

  it("recusa chat.type fora do vocabulário", () => {
    const invalido = {
      update_id: 1,
      message: { ...UPDATE_VALIDO.message, chat: { id: 9, type: "canal" } },
    };
    const leitura = lerEnvelopeTelegram(json(invalido));
    expect(leitura.ok).toBe(false);
    if (!leitura.ok) expect(leitura.campos).toContain("message.chat.type");
  });

  it("aceita update só com edited_message (mas a ingestão o ignora)", () => {
    const leitura = lerEnvelopeTelegram(json({ update_id: 7, edited_message: UPDATE_VALIDO.message }));
    expect(leitura.ok).toBe(true);
    if (leitura.ok) expect(mensagemDeEntrada(leitura.update)).toBeNull();
  });
});

describe("mensagemDeEntrada", () => {
  it("normaliza chat privado e apara o texto", () => {
    const leitura = lerEnvelopeTelegram(json(UPDATE_VALIDO));
    if (!leitura.ok) throw new Error("fixture inválida");
    const entrada = mensagemDeEntrada(leitura.update);
    expect(entrada).not.toBeNull();
    expect(entrada).toMatchObject({
      updateId: 900001,
      messageId: 42,
      chatId: "555000111",
      isGroup: false,
      fromId: "777000222",
      fromName: "Ana Souza",
      text: "Olá, queria saber do frete",
    });
    expect(entrada?.timestamp).toBe(new Date(1_767_225_600 * 1000).toISOString());
  });

  it("marca grupo por chat.type, não pelo sinal do id", () => {
    const grupo = {
      update_id: 8,
      message: {
        ...UPDATE_VALIDO.message,
        chat: { id: -1_001_234, type: "supergroup", title: "Equipe" },
      },
    };
    const leitura = lerEnvelopeTelegram(json(grupo));
    if (!leitura.ok) throw new Error("fixture inválida");
    expect(mensagemDeEntrada(leitura.update)).toMatchObject({
      chatId: "-1001234",
      isGroup: true,
    });
  });

  it("devolve null para mensagem sem texto (mídia fica para outra fatia)", () => {
    const midia = {
      update_id: 9,
      message: { ...UPDATE_VALIDO.message, text: undefined, photo: [{ file_id: "x" }] },
    };
    const leitura = lerEnvelopeTelegram(json(midia));
    if (!leitura.ok) throw new Error("fixture inválida");
    expect(mensagemDeEntrada(leitura.update)).toBeNull();
  });

  it("devolve null para texto vazio ou só espaços", () => {
    const vazio = { update_id: 10, message: { ...UPDATE_VALIDO.message, text: "   " } };
    const leitura = lerEnvelopeTelegram(json(vazio));
    if (!leitura.ok) throw new Error("fixture inválida");
    expect(mensagemDeEntrada(leitura.update)).toBeNull();
  });

  it("não inventa remetente quando o update não traz from", () => {
    const semFrom = { update_id: 11, message: { ...UPDATE_VALIDO.message, from: undefined } };
    const leitura = lerEnvelopeTelegram(json(semFrom));
    if (!leitura.ok) throw new Error("fixture inválida");
    expect(mensagemDeEntrada(leitura.update)).toMatchObject({ fromId: null, fromName: null });
  });
});
