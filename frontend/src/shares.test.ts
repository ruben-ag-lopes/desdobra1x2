import assert from "node:assert/strict";
import test from "node:test";
import { ALL_IDS, defaultShares, setShare } from "./shares.ts";

test("os pesos antes do cálculo refletem os jogos de cada modelo e mantêm o total", () => {
  function model(modelo: string, jogos_boletim: number, elo: number) {
    return {
      modelo, jogos_boletim, titulo: modelo, descricao: "", dados: "", notas: [], pesos_completos: {},
      criterios: [
        { id: "elo", nome: "Elo", peso: elo, detalhe: "" },
        { id: "casa", nome: "Casa", peso: 1 - elo, detalhe: "" },
      ],
    };
  }
  const models = [model("a", 3, 0.8), model("b", 1, 0.6)];
  const original = defaultShares(models, new Map());
  assert.deepEqual(original, { elo: 75, casa: 25, ataque: 0, defesa: 0, h2h: 0 });
  assert.deepEqual(setShare(original, "elo", 90), { elo: 90, casa: 10, ataque: 0, defesa: 0, h2h: 0 });
  let shares = original;
  for (const id of ALL_IDS) {
    for (const value of [100, 90, 20, 0]) {
      shares = setShare(shares, id, value);
      assert.equal(shares[id], value);
      assert.equal(Object.values(shares).reduce((a, b) => a + b, 0), 100);
    }
  }
});
