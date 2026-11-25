// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { caixaCompleta, montarAposta } from "./aposta.ts";

test("Euromilhões: 5 numbers then 2 stars", () => {
  assert.equal(montarAposta(["3", "4", "6", "7", "8", "1", "2"], 5), "3 4 6 7 8 + 1 2");
});

test("Totoloto: 5 numbers then the lucky number", () => {
  assert.equal(montarAposta(["3", "4", "6", "7", "8", "1"], 5), "3 4 6 7 8 + 1");
});

test("EuroDreams: 6 numbers then the dream number", () => {
  assert.equal(montarAposta(["1", "2", "3", "4", "5", "6", "2"], 6), "1 2 3 4 5 6 + 2");
});

test("a box moves on with two digits, or when a second digit could not fit the game", () => {
  assert.equal(caixaCompleta("12", 49), true);
  assert.equal(caixaCompleta("4", 49), false); // could still become 40-49
  assert.equal(caixaCompleta("5", 49), true); // 50+ does not exist
  assert.equal(caixaCompleta("5", 50), false); // 50 does exist
  assert.equal(caixaCompleta("2", 12), true); // extra numbers up to 12: 20+ does not exist
  assert.equal(caixaCompleta("1", 12), false);
  assert.equal(caixaCompleta("1", 5), true); // EuroDreams dream number: only one digit
  assert.equal(caixaCompleta("0", 49), false);
  assert.equal(caixaCompleta("", 49), false);
});
