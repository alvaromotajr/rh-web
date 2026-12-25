import { pinta, h, campo, aviso, confirma, moeda, opcoes } from "../util.js";
import * as fb from "../fb.js";
import * as dados from "../dados.js";
import * as R from "../regras.js";
import * as Q from "../plr.js";
import { tabelaExcel, baixar } from "../excel.js";

const hoje = new Date();
const rot = (a, s) => `${s}º semestre de ${a}`;

export async function render(el, ctx) {
  el.append(h("h2", {}, "PLR do semestre"));
  if (!ctx.verSalario) { el.append(h("div", { class: "caixa erro" }, "Esta tela mostra valores. Peça ao administrador a permissão “pode ver salário”.")); return; }
  const [fs, sig, crit, avals, par, cad] = await Promise.all([dados.funcionarios(ctx), fb.lista("sigiloso"), fb.lista("criterios_avaliacao"), fb.lista("avaliacoes"), fb.lista("parametros"), dados.cadastros()]);
  const p = {}; par.forEach(x => { try { p[x.chave || x.id] = JSON.parse(x.valor); } catch { /* ignora */ } });
  const D = { fs, crit, avals, par: p };
  const aba = { v: "res" }, corpo = h("div"), abas = h("div", { class: "abas" });
  const desenha = () => {
    pinta(abas, [["res", "Resultado"], ctx.admin && ["crit", "Critérios da avaliação"]].filter(Boolean).map(([k, t]) => h("button", { class: aba.v === k ? "ativa" : "", onclick: () => { aba.v = k; desenha(); } }, t)));
    pinta(corpo, aba.v === "res" ? resultado() : criterios());
  };

  function resultado() {
    const ano = h("select", {}, opcoes([hoje.getFullYear() - 2, hoje.getFullYear() - 1, hoje.getFullYear(), hoje.getFullYear() + 1].map(String), String(hoje.getFullYear()), null)),
      sem = h("select", {}, h("option", { value: 1, selected: hoje.getMonth() < 6 }, "1º (jan a jun)"), h("option", { value: 2, selected: hoje.getMonth() >= 6 }, "2º (jul a dez)")), un = h("select", {}, opcoes(cad.unidades.map(u => u.nome), "", "Todas"));
    const sai = h("div"), mostra = () => {
      const a = +ano.value, s = +sem.value, linhas = Q.calcularSemestre(D, a, s, un.value ? [un.value] : null), mp = Q.par(D, s === 1 ? "plr.mes_pagto_s1" : "plr.mes_pagto_s2");
      const cols = linhas.length ? Object.keys(linhas[0]).filter(c => c !== "id" && c !== "_empresa") : [], tot = linhas.reduce((t, l) => t + l["TOTAL R$"], 0), porU = {};
      linhas.forEach(l => { porU[l.Unidade] = (porU[l.Unidade] || 0) + l["TOTAL R$"]; });
      const fm = (c, v) => v == null ? "" : (/R\$|Valor|Proporcional|Bônus/.test(c) ? moeda(v) : (c === "PLR" ? (v === "OK" ? "OK" : v) : v));
      pinta(sai, h("p", { class: "mudo" }, `Este PLR entra na folha de ${R.MESES[mp - 1]}/${s === 1 ? a : a + 1}. Valor = valor da faixa da média × meses avaliados ÷ 6. O bônus de assiduidade vem por fora da média.`),
        linhas.length ? h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, cols.map(c => h("th", {}, c === "PLR" ? "OK/Ñ" : c)))), h("tbody", {}, linhas.map(l => h("tr", {}, cols.map(c => h("td", {}, fm(c, l[c])))))))) : h("p", { class: "mudo" }, "Nenhum funcionário encontrado."),
        linhas.length > 0 && h("div", {}, h("h3", {}, "Total por unidade"), h("div", { class: "tabela-rolagem" }, h("table", {}, h("tbody", {}, Object.entries(porU).sort().map(([u, v]) => h("tr", {}, h("td", {}, u), h("td", {}, moeda(Math.round(v * 100) / 100))))))),
          h("p", {}, h("b", {}, "Total geral do PLR: "), moeda(Math.round(tot * 100) / 100)),
          h("p", { class: "mudo" }, `OK/Ñ: só informa quem teve média de ${Q.par(D, "plr.limite_ok")}% ou mais, não muda o valor. Quem não tem nenhuma nota no semestre aparece com 0 meses e recebe 0.`),
          h("button", { class: "btn primario", onclick: async () => {
            const reg = linhas.map(l => { const o = {}; cols.forEach(c => { o[c === "PLR" ? "OK/Ñ" : c] = l[c]; }); return o; });
            Object.entries(porU).sort().forEach(([u, v]) => reg.push({ Colaborador: `TOTAL ${u}`, "TOTAL R$": Math.round(v * 100) / 100 })); reg.push({ Colaborador: "TOTAL GERAL", "TOTAL R$": Math.round(tot * 100) / 100 });
            try { await baixar(await tabelaExcel(reg, `PLR ${s}S ${a}`), `PLR_${a}_${s}_semestre.xlsx`); } catch (e) { aviso(e.message, "erro"); } } }, "⬇ Baixar Excel do PLR")));
    };
    [ano, sem, un].forEach(x => x.addEventListener("change", mostra)); mostra();
    return h("div", {}, h("div", { class: "barra" }, campo("Ano", ano), campo("Semestre", sem), campo("Unidade", un)), sai);
  }

  function criterios() {
    const ops = []; for (let a = hoje.getFullYear() - 1; a <= hoje.getFullYear() + 2; a++) [1, 2].forEach(s => ops.push([a, s]));
    const optSem = (sel) => ops.map(([a, s]) => h("option", { value: Q.idxDe(a, s), selected: sel === Q.idxDe(a, s) }, rot(a, s)));
    const atual = Q.idx(hoje.getFullYear(), hoje.getMonth() + 1), todos = [...crit].sort((a, b) => a.ordem - b.ordem);
    const temNotas = sg => avals.some(a => a.notas && sg in a.notas);
    const sigla = h("input", { placeholder: "Ex.: COMUN." }), nome = h("input"), desc = h("input"), ini = h("select", {}, optSem(ops.map(([a, s]) => Q.idxDe(a, s)).find(i => i >= atual)));
    const recarrega = async () => { const n = await fb.lista("criterios_avaliacao"); crit.splice(0, crit.length, ...n); desenha(); };
    const vigHoje = Q.criteriosVigentes(crit, hoje.getFullYear(), hoje.getMonth() + 1).map(c => c.sigla), assidAtual = Q.par(D, "plr.criterio_assiduidade") || "";
    const selAssid = h("select", {}, h("option", { value: "" }, "(nenhum)"), vigHoje.map(s => h("option", { value: s, selected: s === assidAtual }, s)));
    return h("div", {}, h("p", { class: "mudo" }, "Cada critério vale a partir de um semestre. Quem já tem notas não pode ser apagado: encerre a vigência, e os semestres anteriores continuam calculados com o critério antigo."),
      h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Sigla", "Critério", "Vale a partir de", "Situação", "Notas lançadas", ""].map(c => h("th", {}, c)))),
        h("tbody", {}, todos.map(c => { const fimSel = h("select", {}, ops.filter(([a, s]) => Q.idxDe(a, s) > c.inicio_idx).map(([a, s]) => h("option", { value: Q.idxDe(a, s) }, rot(a, s))));
          return h("tr", {}, h("td", {}, c.sigla), h("td", {}, c.nome), h("td", {}, Q.idxRotulo(c.inicio_idx)), h("td", {}, c.fim_idx == null ? "em vigor" : `até o ${Q.idxRotulo(c.fim_idx)}`), h("td", {}, temNotas(c.sigla) ? "sim" : "não"),
            h("td", {}, c.fim_idx == null ? [fimSel, h("button", { class: "btn", onclick: async () => { await fb.salva("criterios_avaliacao", c.id, { fim_idx: +fimSel.value - 1 }); aviso("Encerrado."); recarrega(); } }, "Encerrar")]
              : h("button", { class: "btn", onclick: async () => { await fb.salva("criterios_avaliacao", c.id, { fim_idx: null }); aviso("Voltou a valer."); recarrega(); } }, "Reativar"),
              !temNotas(c.sigla) && h("button", { class: "btn perigo", onclick: async () => { if (await confirma(`Excluir o critério ${c.sigla}?`, "Excluir")) { await fb.remove("criterios_avaliacao", c.id); recarrega(); } } }, "🗑")));
        })))),
      h("div", { class: "caixa", style: "margin-top:14px" }, h("h3", {}, "Acrescentar critério"), h("div", { class: "grade" }, campo("Sigla", sigla), campo("Nome do critério", nome), campo("Descrição (legenda)", desc), campo("Início da vigência", ini)),
        h("div", { class: "barra", style: "margin-top:10px" }, h("button", { class: "btn primario", onclick: async () => {
          const sg = sigla.value.trim().toUpperCase();
          if (!sg || !nome.value.trim()) return aviso("Informe a sigla e o nome do critério.", "erro");
          if (["COLABORADOR", "ADMISSÃO", "TURNO", "CONSIDERAÇÕES", "FALTAS NO MÊS"].includes(sg)) return aviso("Essa sigla é nome de uma coluna da tela; escolha outra.", "erro");
          if (crit.some(c => c.sigla === sg)) return aviso("Já existe um critério com essa sigla.", "erro");
          await fb.salva("criterios_avaliacao", sg.replace(/[\/\\#?\[\]]/g, "-"), { sigla: sg, nome: nome.value.trim(), descricao: desc.value.trim(), inicio_idx: +ini.value, fim_idx: null, ordem: Math.max(-1, ...crit.map(c => c.ordem)) + 1 }, false);
          aviso("Critério cadastrado."); recarrega(); } }, "＋ Acrescentar critério"))),
      h("div", { class: "caixa" }, h("h3", {}, "Bônus de assiduidade"), campo("Critério cuja nota dá direito ao bônus", selAssid),
        h("div", { class: "barra", style: "margin-top:10px" }, h("button", { class: "btn", onclick: async () => { await fb.salva("parametros", "plr.criterio_assiduidade", { chave: "plr.criterio_assiduidade", valor: JSON.stringify(selAssid.value) }); D.par["plr.criterio_assiduidade"] = selAssid.value; aviso("Salvo."); } }, "💾 Salvar critério do bônus"))));
  }
  el.append(abas, corpo); desenha();
}
