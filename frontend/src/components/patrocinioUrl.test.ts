import assert from "node:assert/strict";
import test from "node:test";
import { destinoPatrocinio } from "./patrocinioUrl.ts";

test("só apresenta destinos HTTPS absolutos e sem credenciais", () => {
  for (const valor of [undefined, "", "/teste", "http://example.org", "javascript:void(0)", "https://a:b@example.org"]) {
    assert.equal(destinoPatrocinio(valor), null);
  }
  assert.equal(destinoPatrocinio("https://example.org"), "https://example.org/");
});
