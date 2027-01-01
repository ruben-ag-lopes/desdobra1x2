import assert from "node:assert/strict";
import test from "node:test";
import { concursoDisponivel } from "./concurso.ts";

test("a escolha mantém-se se o concurso continuar disponível após a atualização", () => {
  const novo = { concurso: "105/2026", anterior: { concurso: "104/2026" } };
  assert.equal(concursoDisponivel(novo, ""), "105/2026");
  assert.equal(concursoDisponivel(novo, "104/2026"), "104/2026");
  assert.equal(concursoDisponivel(novo, "103/2026"), undefined);
});
