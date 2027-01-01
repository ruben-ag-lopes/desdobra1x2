import assert from "node:assert/strict";
import test from "node:test";
import { validarLeitura } from "./leituraLocal.ts";

const exemplo = {
  completa: true, instrucoes_legiveis: true, areas_legiveis: true, estado: "premio",
  regra: "Cada estrela ganha.", observacao: "Duas estrelas.",
  premios: [{ motivo: "Casa 1", centimos: 250 }, { motivo: "Casa 3", centimos: 500 }], total_centimos: 750,
};

test("soma apenas ganhos consistentes em cêntimos", () => {
  assert.equal(validarLeitura(exemplo).total_centimos, 750);
  assert.equal(validarLeitura({ ...exemplo, premios: [], total_centimos: 0, estado: "sem_premio" }).estado, "sem_premio");
});

test("rejeita leituras incompletas e contraditórias", () => {
  for (const erro of [{ completa: false }, { instrucoes_legiveis: false }, { areas_legiveis: false },
    { total_centimos: 500 }, { estado: "sem_premio" }, { regra: "" }, { premios: [null] }]) {
    assert.equal(validarLeitura({ ...exemplo, ...erro }).estado, "inconclusivo");
  }
});
