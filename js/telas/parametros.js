import { h, aviso, confirma } from "../util.js";
import * as fb from "../fb.js";
import { PADRAO as P2 } from "../plr.js";
import { PAD as P5 } from "../verbas.js";

// Valores que mudam com o tempo. Padrões = os do sistema antigo; o que você salva aqui vale no lugar deles.
const PADROES = { ...P5, "folha.desc_alim_pct": 1.5, "folha.desc_alim_teto": 77.30, "folha.limite_cb": "08:47", "folha.adiant_pct": 30.0, "folha.faltas_periodo": "mes_civil", "ajuda.valor_km": 0.72, "vr.valor_dia": 35.04, ...P2 };
const AJUDA = { "inss.rescisao": "[[limite da faixa, alíquota %], ...] (rescisão)", "inss.rescisao_teto": "teto do INSS na rescisão (R$)", "irrf.rescisao": "[[até R$, alíquota %, dedução R$], ...]", "irrf.ultima": "[alíquota %, dedução R$] acima da última faixa", "he.encargos": "multiplicador de encargos da calculadora de HE", "lifecard.valor": "valor por funcionário na listagem Lifecard (R$)", "folha.faltas_periodo": "mes_civil ou janela (dia 21 ao dia 20)", "folha.limite_cb": "HH:MM de faltas no período acima do qual perde a cesta básica", "folha.adiant_pct": "% do adiantamento (30 = 30%)",
  "folha.desc_alim_pct": "% do salário descontado de alimentação", "folha.desc_alim_teto": "teto do desconto de alimentação (R$)", "ajuda.valor_km": "valor padrão por km (R$)", "vr.valor_dia": "VR por dia (R$)",
  "plr.tabela": "[[a partir de X% da média, valor do semestre inteiro], ...]", "inss.13": "[[limite da faixa, alíquota %], ...]", "plr.mes_pagto_s1": "mês da folha que paga o PLR do 1º semestre", "plr.mes_pagto_s2": "mês da folha que paga o PLR do 2º semestre (ano seguinte)",
  "plr.bonus_assiduidade": "valor do bônus de assiduidade (R$)", "plr.assid_min": "nota mínima no critério de assiduidade", "plr.limite_ok": "média mínima (%) para marcar OK no PLR", "plr.bonus_proporcional": "true ou false" };

export async function render(el, ctx) {
  el.append(h("h2", {}, "Parâmetros (valores)"));
  const salvos = Object.fromEntries((await fb.lista("parametros")).map(x => [x.chave || x.id, x.valor]));
  const chaves = [...new Set([...Object.keys(PADROES), ...Object.keys(salvos).filter(k => !k.startsWith("recibo_") && !k.startsWith("convenio.") && !k.startsWith("plr.criterio"))])].sort();
  const linhas = chaves.map(k => { const atual = k in salvos ? salvos[k] : JSON.stringify(PADROES[k]); return { k, atual, ta: h("input", { value: atual, style: "min-width:260px" }), eh: k in salvos }; });
  el.append(h("div", { class: "caixa" }, "Os valores são escritos em formato simples: números como 30 ou 77.3 (com ponto), textos entre aspas como \"janela\", listas como [[50,125],[70,200]]. Se digitar algo inválido, o site avisa e não salva."),
    h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Chave", "Valor", "O que é", "Origem"].map(c => h("th", {}, c)))),
      h("tbody", {}, linhas.map(l => h("tr", {}, h("td", {}, l.k), h("td", {}, l.ta), h("td", {}, AJUDA[l.k] || ""), h("td", {}, l.eh ? "salvo" : "padrão")))))),
    h("div", { class: "barra", style: "margin-top:12px" }, h("button", { class: "btn primario", onclick: async () => {
      const ops = [];
      for (const l of linhas) { if (l.ta.value === l.atual) continue; try { JSON.parse(l.ta.value); } catch { return aviso(`Valor inválido em ${l.k}.`, "erro"); } ops.push({ col: "parametros", id: l.k, dados: { chave: l.k, valor: l.ta.value } }); }
      if (!ops.length) return aviso("Nada mudou.");
      if (!(await confirma(`Salvar ${ops.length} parâmetro(s)?`, "Salvar"))) return;
      await fb.lote(ops); aviso("Parâmetros salvos. Abra as telas de novo para valer."); el.replaceChildren(); render(el, ctx); } }, "💾 Salvar alterações")));
}
