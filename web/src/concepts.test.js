import test from "node:test";
import assert from "node:assert/strict";
import { CONCEPTS, leadsTo, learningPath } from "./concepts.js";

test("todos los requisitos existen y cada concepto tiene texto", () => {
  for (const [id, c] of Object.entries(CONCEPTS)) {
    assert.ok(c.title && c.simple.length > 20, id);
    for (const req of c.requires) assert.ok(CONCEPTS[req], `${id} requiere ${req}`);
  }
});

test("no hay ciclos y el camino va de lo basico a lo avanzado", () => {
  for (const id of Object.keys(CONCEPTS)) {
    const path = learningPath(id);
    assert.equal(path[path.length - 1], id);
    assert.equal(new Set(path).size, path.length);
    path.forEach((key, i) => {
      for (const req of CONCEPTS[key].requires) assert.ok(path.indexOf(req) < i, `${key} antes que ${req}`);
    });
  }
});

test("leadsTo es el inverso de requires", () => {
  assert.ok(leadsTo("fourier").includes("armonico"));
  assert.ok(leadsTo("senal").includes("frecuencia"));
});
