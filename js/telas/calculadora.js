import { h, campo, moeda, pinta, mascaraHora } from "../util.js";
import * as dados from "../dados.js";
import * as V from "../verbas.js";

export async function render(el, ctx) {
  el.append(h("h2", {}, "Calculadora de horas extras"));
  const par = await dados.parametros();
  const sal = h("input", { placeholder: "0,00", inputmode: "decimal" }), tipo = h("select", {}, Object.keys(V.TIPOS_CALC).map(t => h("option", {}, t))), hh = mascaraHora(h("input", { placeholder: "HH:MM", size: 6 })), saida = h("div");
  const calc = () => {
    const s = Number(String(sal.value).replace(/\./g, "").replace(",", ".")), m = V.parseHHMM(hh.value);
    if (!(s > 0) || !m) return pinta(saida, h("p", { class: "mudo" }, "Informe o salário e as horas no formato HH:MM."));
    const r = V.calcHE(s, tipo.value, m, par), c = (t, v) => h("div", { class: "caixa", style: "flex:1;min-width:170px" }, h("div", { class: "mudo" }, t), h("b", { style: "font-size:1.2em" }, moeda(v)));
    pinta(saida, h("div", { class: "barra", style: "flex-wrap:wrap" }, c("Valor da hora extra", r.valor_hora), c("Sub-total", r.total), c("Reflexo (DSR)", r.reflexo)),
      h("div", { class: "barra", style: "flex-wrap:wrap" }, c("Total a receber", r.receber), c(`Total com encargos (×${String(V.getp(par, "he.encargos")).replace(".", ",")})`, r.encargos)),
      h("p", { class: "mudo" }, "Base: salário ÷ 220 horas. Reflexo só para HE 100% e HE noturna, como na macro: total ÷ 26 × 4."));
  };
  [sal, tipo, hh].forEach(x => x.addEventListener("input", calc)); hh.addEventListener("blur", calc);
  el.append(h("div", { class: "caixa" }, h("div", { class: "grade" }, campo("Salário base (R$)", sal, "Pode digitar com vírgula, ex.: 2087,00"), campo("Tipo de hora extra", tipo), campo("Horas (HH:MM)", hh))), saida);
  calc();
}
