import assert from "node:assert/strict";
import test from "node:test";
import { noticias, noticiasRecentes } from "./raspadinhas.ts";

test("o prazo conta desde o prémio e termina à meia-noite de Lisboa no 60.º dia", () => {
  const noticia = { ...noticias[0], premio: "2026-06-01", publicacao: "2026-06-05", euros: 10000 };
  const antes = new Date("2026-07-30T22:59:59Z");
  assert.deepEqual(noticiasRecentes(antes, [noticia]), [noticia]);
  assert.deepEqual(noticiasRecentes(new Date("2026-07-30T23:00:00Z"), [noticia]), []);
  assert.deepEqual(noticiasRecentes(antes, [
    { ...noticia, euros: 9999 },
    { ...noticia, premio: "2026-08-01" },
    { ...noticia, publicacao: "2026-08-01" },
  ]), []);
});
