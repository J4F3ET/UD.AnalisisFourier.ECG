import { test } from "node:test";
import assert from "node:assert/strict";
import {
  num,
  signedTerm,
  squareWaveTex,
  squareCoefTex,
  squarePartialSumTex,
  periodicTex,
  seriesTex,
  coefTex,
  discreteCoefTex,
  partialSumTex,
  transformTex,
  inverseTex,
  inverseBandTex,
  expDecayTex,
  expDecayResultTex,
  sampledTex,
  filterTex,
} from "./formulas.js";

test("num redondea a los decimales indicados", () => {
  assert.equal(num(1.23456), "1.235");
  assert.equal(num(1.23456, 2), "1.23");
  assert.equal(num(2, 1), "2.0");
  assert.equal(num(0.5, 0), "1");
});

test("num usa signo menos y nunca devuelve -0.000", () => {
  assert.equal(num(-2.5), "-2.500");
  assert.equal(num(-0.0001), "0.000");
  assert.equal(num(-0), "0.000");
  assert.equal(num(0), "0.000");
});

test("signedTerm pone + o - segun el signo del coeficiente", () => {
  assert.equal(signedTerm(0.123, "x"), String.raw`+ 0.123\,x`);
  assert.equal(signedTerm(-0.123, "x"), String.raw`- 0.123\,x`);
  assert.equal(signedTerm(-0.0001, "x"), String.raw`+ 0.000\,x`);
});

test("partialSumTex con N=3 incluye a0/2, signos y cdots", () => {
  const s = partialSumTex(3, [0.2, 0.5, -0.1], [0, 0.25, 0.05], 2);
  assert.ok(s.includes("0.100"), "a0/2 = 0.100");
  assert.ok(s.includes("+ 0.500"), "a1 positivo");
  assert.ok(s.includes("- 0.100"), "a2 negativo");
  assert.ok(s.includes("+ 0.250"), "b1 positivo");
  assert.ok(s.includes("+ 0.050"), "b2 positivo");
  assert.ok(s.includes("S_{3}(t)"), "muestra N");
  assert.ok(s.includes("\\cdots"), "N > k => cdots");
});

test("partialSumTex sin cdots cuando N no supera k", () => {
  const s = partialSumTex(2, [0.2, 0.5], [0, 0.25], 2);
  assert.ok(!s.includes("\\cdots"));
});

test("squarePartialSumTex N=5 contiene \\frac{4", () => {
  assert.ok(squarePartialSumTex(5).includes("\\frac{4"));
  assert.ok(squarePartialSumTex(5, 1).includes("\\frac{4"));
});

test("squarePartialSumTex con A numerica incluye coeficientes numericos y cdots", () => {
  const s = squarePartialSumTex(7, 1);
  assert.ok(s.includes("1.273"), "4/pi = 1.273");
  assert.ok(s.includes("\\cdots"), "mas de 3 terminos impares");
});

test("ninguna formula usa \\sin( (la notacion es \\operatorname{sen})", () => {
  const all = [
    squareWaveTex(),
    squareCoefTex(),
    squarePartialSumTex(5),
    squarePartialSumTex(5, 1),
    periodicTex(0.5),
    seriesTex(),
    coefTex(),
    discreteCoefTex(),
    partialSumTex(3, [0.2, 0.5, -0.1], [0, 0.25, 0.05], 2),
    transformTex(),
    inverseTex(),
    inverseBandTex(10),
    expDecayTex(),
    expDecayResultTex(),
    sampledTex(360),
    filterTex(),
  ];
  for (const f of all) {
    assert.ok(!f.includes("\\sin("), `usa \\sin( en: ${f}`);
  }
});

test("periodicTex muestra T con 2 decimales y omega = 2pi/T", () => {
  const s = periodicTex(1);
  assert.ok(s.includes("T=1.00"));
  assert.ok(s.includes("6.283"));
});

test("sampledTex usa la frecuencia de muestreo dada", () => {
  assert.ok(sampledTex(360).includes("\\frac{1}{360}"));
});

test("expDecayResultTex contiene el modulo con a^2", () => {
  const s = expDecayResultTex(5);
  assert.ok(s.includes("\\sqrt{25+\\omega^2}"));
});
