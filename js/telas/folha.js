import { pinta, h, campo, aviso, moeda, opcoes, ordena } from "../util.js";
import * as fb from "../fb.js";
import * as R from "../regras.js";
import * as P from "../pagamento.js";
import { carregaD, empresasDe } from "../basepag.js";
import { seletorCompetencia, estado, escolheFunc } from "../ui.js";
import { folhaExcel, baixar } from "../excel.js";

const guarda = (k, v) => { try { localStorage.setItem("rh_" + k, JSON.stringify(v)); } catch { /* sem armazenamento */ } };
const lePref = k => { try { return JSON.parse(localStorage.getItem("rh_" + k)); } catch { return null; } };

export async function render(el, ctx) {
  el.append(h("h2", {}, "Folha de pagamento"));
  if (!ctx.verSalario) { el.append(h("div", { class: "caixa erro" }, "Esta tela mostra salários. Peça ao administrador a permissão “pode ver salário”.")); return; }
  const area = h("div"), empSel = h("select", {});
  let D = null, empresas = [];
  const cols = lePref("folha.colunas") || P.COLUNAS;
  const colsSel = Object.fromEntries(P.COLUNAS.map(c => [c, h("input", { type: "checkbox", checked: cols.includes(c) || c === "NOME COMPLETO", disabled: c === "NOME COMPLETO" || c === "VR" })]));
  colsSel.VR.checked = true;
  const escolhidas = () => { const l = P.COLUNAS.filter(c => colsSel[c].checked); guarda("folha.colunas", l); return l; };

  async function monta() {
    pinta(area, h("p", { class: "mudo" }, "Calculando…"));
    D = await carregaD(ctx, estado.ano, estado.mes);
    empresas = empresasDe(D);
    const atual = empSel.value; empSel.replaceChildren(...opcoes(empresas, atual, null)); if (empresas.includes(atual)) empSel.value = atual;
    mostra();
  }
  function mostra() {
    const emp = empSel.value || empresas[0], { ano, mes } = estado, cs = escolhidas();
    const [hi, hf] = R.janela(ano, mes), linhas = P.calcularFolha(D, ano, mes, emp);
    if (!linhas.length) return pinta(area, h("p", { class: "mudo" }, "Nenhum funcionário ativo nesta empresa."));
    const obs = [P.avisoNoturno(linhas), P.informativos(D, emp, ano, mes), P.avisoVR(linhas)].filter(Boolean).join("\n") || null;
    const semAdi = !D.adiant.length;
    const fmtC = (c, v) => (P.COLUNAS_DINHEIRO.includes(c) && v != null && v !== "") ? moeda(v) : (v ?? "");
    const tot = c => linhas.reduce((s, l) => s + (+l[c] || 0), 0);
    pinta(area, 
      h("p", { class: "mudo" }, `Competência ${String(mes).padStart(2, "0")}/${ano} • horas extras de ${R.brCurta(hi)} a ${R.brCurta(hf)} • faltas do ${P.par(D, "folha.faltas_periodo") === "janela" ? "período 21→20" : "mês " + String(mes).padStart(2, "0")} • VT, VR, convênio (MÉDICA) e coparticipação vêm das telas próprias.`),
      semAdi && h("div", { class: "caixa aviso-amarelo" }, "O adiantamento desta competência ainda não foi gerado (tela Adiantamento): a coluna ADIANT fica em branco."),
      obs && obs.includes("OBS 4") && h("div", { class: "caixa aviso-amarelo", style: "white-space:pre-line" }, obs.slice(obs.indexOf("OBS 4"))),
      h("div", { class: "tabela-rolagem" }, h("table", { class: "folha" }, h("thead", {}, h("tr", {}, cs.map(c => h("th", {}, c)))),
        h("tbody", {}, linhas.map(l => h("tr", {}, cs.map(c => h("td", { class: P.COLUNAS_DINHEIRO.includes(c) ? "dir" : "" }, fmtC(c, l[c])))))),
        h("tfoot", {}, h("tr", {}, cs.map((c, i) => h("td", { class: "dir" }, i === 0 ? "TOTAL" : P.COLUNAS_DINHEIRO.includes(c) ? moeda(tot(c)) : "")))))),
      obs && h("div", { class: "caixa", style: "white-space:pre-line;margin-top:14px" }, obs),
      h("div", { class: "barra", style: "margin-top:14px" },
        h("button", { class: "btn primario", onclick: async ev => { const bt = ev.currentTarget; bt.disabled = true; try { await baixar(await folhaExcel([[null, linhas]], `Folha ${emp} ${String(mes).padStart(2, "0")}-${ano}`, obs, cs), `Folha_${emp.replace(/ /g, "_")}_${ano}-${String(mes).padStart(2, "0")}.xlsx`); } catch (e) { aviso(e.message, "erro"); } bt.disabled = false; } }, "⬇ Baixar Excel"),
        h("button", { class: "btn", onclick: () => imprime(linhas, cs, emp, ano, mes, obs) }, "🖨️ Imprimir / salvar em PDF")));
  }
  const detalhes = h("details", { class: "caixa" }, h("summary", {}, "Colunas que aparecem (tela, Excel e PDF)"), h("div", { class: "grade", style: "margin-top:10px" }, P.COLUNAS.map(c => h("label", { class: "check" }, colsSel[c], c))));
  P.COLUNAS.forEach(c => colsSel[c].addEventListener("change", () => D && mostra()));
  empSel.addEventListener("change", () => D && mostra());
  el.append(seletorCompetencia(monta), h("div", { class: "barra" }, campo("Empresa", empSel)), detalhes, painelPLR(), area);

  // PLR: por enquanto lançado à mão (o cálculo automático vem junto com as avaliações, etapa 4)
  function painelPLR() {
    const pess = h("div"), val = h("input", { type: "number", step: "0.01", min: 0 });
    const caixa = h("details", { class: "caixa" }, h("summary", {}, "PLR do mês (corrigir à mão)"), pess);
    let pe = null;
    caixa.addEventListener("toggle", async () => {
      if (!caixa.open || pe) return;
      const fs = (D?.fs || []).filter(f => !f.demissao); pe = escolheFunc(fs);
      pess.replaceChildren(h("p", { class: "mudo" }, "Nos meses em que o PLR é pago, ele já vem calculado pelas avaliações. Use aqui só para corrigir: o valor digitado vale no lugar do calculado."),
        pe.el, h("div", { class: "grade", style: "margin-top:10px" }, campo("Valor do PLR (R$)", val)),
        h("div", { class: "barra", style: "margin-top:10px" }, h("button", { class: "btn primario", onclick: async () => {
          const f = pe.valor(); if (!f) return aviso("Escolha o funcionário.", "erro");
          const c = R.comp(estado.ano, estado.mes);
          if (+val.value > 0) await fb.salva("plr_folha", `${c}_${f.id}`, { competencia: c, func_id: f.id, valor: +val.value }, false); else await fb.remove("plr_folha", `${c}_${f.id}`);
          aviso(+val.value > 0 ? "PLR lançado." : "PLR removido."); await monta();
        } }, "Salvar (valor 0 remove)")));
    });
    return caixa;
  }
  monta();
}

function imprime(linhas, cols, emp, ano, mes, obs) {
  const w = window.open("", "_blank"); if (!w) return aviso("O navegador bloqueou a janela. Permita pop-ups para este site.", "erro");
  const din = P.COLUNAS_DINHEIRO, br = (c, v) => din.includes(c) ? (v == null || v === "" ? "" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })) : (v ?? "");
  const esc = s => String(s ?? "").replace(/[&<>]/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[m]));
  const tot = c => linhas.reduce((s, l) => s + (+l[c] || 0), 0);
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Folha ${esc(emp)} ${mes}/${ano}</title><style>@page{size:A4 landscape;margin:8mm}body{font:7px Arial}h3{font-size:11px;margin:0 0 4px}
table{border-collapse:collapse;width:100%}th{background:#1f3b5c;color:#fff;padding:2px}td{border:.3px solid #999;padding:1px 2px;text-align:center}td.d{text-align:right}tr:nth-child(even) td{background:#eef2f7}tfoot td{font-weight:bold;background:#dbe4ef}</style></head><body>
<h3>FOLHA DE PAGAMENTO - ${String(mes).padStart(2, "0")}/${ano} - ${esc(emp)}</h3><table><thead><tr>${cols.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>
${linhas.map(l => `<tr>${cols.map(c => `<td class="${din.includes(c) ? "d" : ""}">${esc(br(c, l[c]))}</td>`).join("")}</tr>`).join("")}</tbody>
<tfoot><tr>${cols.map((c, i) => `<td class="d">${i === 0 ? "TOTAL" : din.includes(c) ? esc(br(c, tot(c))) : ""}</td>`).join("")}</tr></tfoot></table>
${obs ? `<p style="white-space:pre-line;font-size:8px;margin-top:8px">${esc(obs)}</p>` : ""}<script>onload=()=>setTimeout(()=>print(),300)<\/script></body></html>`);
  w.document.close();
}
