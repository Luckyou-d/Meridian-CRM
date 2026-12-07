import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

import lacunas from "../fork-known-gaps.json";

/**
 * A LISTA DE LACUNAS DO FORK NÃO PODE CRESCER EM SILÊNCIO.
 *
 * `tests/fork-known-gaps.json` decide quais arquivos o CI deixa de rodar
 * (`FORK_GAPS=1`). Uma lista de exclusão sem catraca é o começo do fim: em três
 * meses ela tem quarenta entradas, ninguém sabe quem pôs a última, e o verde do
 * CI deixa de significar qualquer coisa.
 *
 * Três travas, todas baratas:
 *
 *  1. o arquivo excluído EXISTE — entrada velha é exclusão que virou mentira;
 *  2. a entrada está DOCUMENTADA em `docs/FORK-NOTES.md`, com o caminho escrito;
 *  3. a `classe` é uma das três declaradas — "outro" é como se pula a conversa
 *     sobre por que aquilo está vermelho.
 *
 * O que este arquivo NÃO faz: julgar se a exclusão é justa. Isso é leitura
 * humana, e o lugar dela é o FORK-NOTES.
 */

const RAIZ = path.resolve(__dirname, "../..");
const CLASSES = ["ambiente", "upstream", "herdado"] as const;

const NOTAS = fs.readFileSync(path.join(RAIZ, "docs/FORK-NOTES.md"), "utf8");

describe("lacunas conhecidas do fork", () => {
  it("a lista não está vazia — vazia significa 'nada excluído', e o teste passaria sem medir nada", () => {
    expect(lacunas.length).toBeGreaterThan(0);
  });

  it("todo arquivo excluído existe no disco", () => {
    const ausentes = lacunas
      .filter((lacuna) => !fs.existsSync(path.join(RAIZ, lacuna.file)))
      .map((lacuna) => lacuna.file);

    expect(
      ausentes,
      "entrada obsoleta: o arquivo saiu da árvore, então a exclusão não exclui mais " +
        "nada — e uma exclusão morta é pior que nenhuma, porque parece cobertura",
    ).toEqual([]);
  });

  it("todo arquivo excluído está documentado no FORK-NOTES", () => {
    const semDocumentacao = lacunas
      .filter((lacuna) => !NOTAS.includes(lacuna.file) && !NOTAS.includes(path.basename(lacuna.file)))
      .map((lacuna) => lacuna.file);

    expect(
      semDocumentacao,
      "arquivo excluído do CI sem menção em docs/FORK-NOTES.md: quem for excluir precisa " +
        "escrever por que, num lugar que a próxima pessoa lê",
    ).toEqual([]);
  });

  it("toda entrada declara uma classe conhecida e um motivo com conteúdo", () => {
    for (const lacuna of lacunas) {
      expect(CLASSES, `${lacuna.file}: classe desconhecida '${lacuna.classe}'`).toContain(
        lacuna.classe,
      );
      expect(
        lacuna.motivo.length,
        `${lacuna.file}: motivo curto demais para dizer alguma coisa`,
      ).toBeGreaterThan(40);
    }
  });

  it("nenhum arquivo aparece duas vezes", () => {
    const vistos = new Set<string>();
    const repetidos: string[] = [];
    for (const lacuna of lacunas) {
      if (vistos.has(lacuna.file)) repetidos.push(lacuna.file);
      vistos.add(lacuna.file);
    }
    expect(repetidos, "duas entradas para o mesmo arquivo: a segunda não mede nada").toEqual([]);
  });

  it("classes 'ambiente' não escondem teste que rodaria no CI", () => {
    // A classe `ambiente` existe para falha de MÁQUINA (Windows, falta de jq),
    // não para falha de runner. Se um caso desta classe rodaria no Ubuntu do CI,
    // excluí-lo apaga cobertura real. Este teste não sabe distinguir sozinho —
    // ele só impede que a classe vire depósito: no máximo 3 entradas.
    const ambiente = lacunas.filter((lacuna) => lacuna.classe === "ambiente");
    expect(
      ambiente.length,
      "a classe 'ambiente' passou de 3 entradas: ou o ambiente piorou, ou ela virou o " +
        "lugar onde se esconde o que não é ambiente",
    ).toBeLessThanOrEqual(3);
  });
});
