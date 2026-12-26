import { pinta, h, campo, aviso, moeda, opcoes, num } from "../util.js";
import * as fb from "../fb.js";
import * as dados from "../dados.js";
import * as Q from "../plr.js";
import { r2 } from "../pagamento.js";
import * as PR from "../pdfrec.js";
import { decimoPrevistoExcel, decimoFechadoExcel, baixar } from "../excel.js";

const hoje = new Date();

export async function render(el, ctx) {
  el.append(h("h2", {}, "13º salário"));
  if (!ctx.verSalario) { el.append(h("div", { class: "caixa erro" }, "Esta tela mostra salários. Peça ao administrador a permissão “pode ver salário”.")); return; }
  const [fs, sig, antecs, par] = await Promise.all([dados.funcionarios(ctx), fb.lista("sigiloso"), fb.lista("antecipacoes"), fb.lista("parametros")]);
  const s = Object.fromEntries(sig.map(x => [x.id, x])), p = {}; par.forEach(x => { try { p[x.chave || x.id] = JSON.parse(x.valor); } catch { /* ignora */ } });
  const D = { fs: fs.map(f => ({ ...f, salario: s[f.id]?.salario ?? 0 })), antecs, par: p, fechado: [] };
  const anos = [hoje.getFullYear() - 1, hoje.getFullYear(), hoje.getFullYear() + 1], ano = h("select", {}, anos.map(a => h("option", { value: a, selected: a === hoje.getFullYear() }, a)));
  const abas = h("div", { class: "abas" }), corpo = h("div"); let aba = "prev";
  const desenha = async () => {
    pinta(abas, [["prev", "Previsto"], ["p1", "1ª parcela (contabilidade)"], ["p2", "2ª parcela (contabilidade)"]].map(([k, t]) => h("button", { class: aba === k ? "ativa" : "", onclick: () => { aba = k; desenha(); } }, t)));
    pinta(corpo, h("p", { class: "mudo" }, "Carregando…"));
    D.fechado = aba === "prev" ? [] : await fb.lista("decimo_fechado", [["ano", "==", +ano.value]]).catch(() => []);
    pinta(corpo, aba === "prev" ? previsto() : fechado(aba === "p1" ? 1 : 2));
  };
  const totEmp = (linhas, k) => { const o = {}; linhas.forEach(l => { o[l.EMPRESA] = r2((o[l.EMPRESA] || 0) + (+l[k] || 0)); }); return Object.entries(o).sort(); };
  const tabela = (cols, linhas, fmt = (c, v) => v) => h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, cols.map(c => h("th", {}, c)))), h("tbody", {}, linhas.map(l => h("tr", {}, cols.map(c => h("td", {}, fmt(c, l[c]))))))));
  const resumoTab = (lista, tit) => h("div", {}, h("h3", {}, tit), h("div", { class: "tabela-rolagem" }, h("table", {}, h("tbody", {}, lista.map(([e, v]) => h("tr", {}, h("td", {}, e), h("td", {}, moeda(v))))))));

  function previsto() {
    const a = +ano.value, linhas = Q.decimo(D, a);
    if (!linhas.length) return h("p", { class: "mudo" }, "Nenhum funcionário ativo com admissão neste ano ou antes.");
    const ants = antecs.filter(x => Q.TIPOS_13.includes(x.tipo) && String(x.data).slice(0, 4) === String(a)), din = new Set(["SALÁRIO", "VALOR 13º", "1ª PARCELA", "2ª PARCELA (C/ INSS)", "TOTAL BRUTO", "ANTECIPADO 13º", "VALOR LÍQUIDO"]);
    const cols = ["NOME", "ADMISSÃO", "SALÁRIO", "AVOS", "VALOR 13º", "1ª PARCELA", "2ª PARCELA (C/ INSS)", "TOTAL BRUTO", "ANTECIPADO 13º", "VALOR LÍQUIDO", "DATA ANTECIPAÇÃO", "EMPRESA"];
    return h("div", {}, ants.length > 0 && h("div", { class: "caixa" }, `Há ${ants.length} antecipação(ões) de 13º lançada(s) em ${a}, somando ${moeda(r2(ants.reduce((t, x) => t + x.valor, 0)))}. Aparecem na coluna ANTECIPADO 13º e já estão descontadas do valor líquido.`),
      tabela(cols, linhas, (c, v) => din.has(c) ? moeda(v) : v), resumoTab(totEmp(linhas, "VALOR LÍQUIDO"), "Total líquido por empresa"),
      h("p", { class: "mudo" }, "Avos: 12 para quem entrou antes do ano; senão, 13 menos o mês de admissão. O INSS usa a tabela “inss.13” dos Parâmetros. Antecipações de 13º lançadas no ano são abatidas do valor líquido."),
      h("button", { class: "btn primario", onclick: async () => { try { await baixar(await decimoPrevistoExcel(linhas), `Decimo_Terceiro_${a}.xlsx`); } catch (e) { aviso(e.message, "erro"); } } }, "⬇ Baixar Excel do 13º"));
  }
  function fechado(parc) {
    const a = +ano.value, nome = `${parc}ª parcela`, base = Q.fechadoLinhas(D, a, parc), emps = ["Todas", ...new Set(base.map(l => l.EMPRESA))].sort((x, y) => x === "Todas" ? -1 : x.localeCompare(y, "pt-BR"));
    const emp = h("select", {}, opcoes(emps, "Todas", null)), area = h("div");
    const pinta2 = () => {
      const vis = base.filter(l => emp.value === "Todas" || l.EMPRESA === emp.value);
      const ed = vis.map(l => ({ l, i: h("input", { class: "num", placeholder: "1.043,50", value: l.VALOR ? String(l.VALOR).replace(".", ",") : "" }) }));
      pinta(area, h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Nome", "Empresa", "Salário", `Valor ${nome} (holerite)`, "Antecipado"].map(c => h("th", {}, c)))),
        h("tbody", {}, ed.map(({ l, i }) => h("tr", {}, h("td", {}, l.NOME), h("td", {}, l.EMPRESA), h("td", {}, moeda(l.SALÁRIO)), h("td", {}, i), h("td", {}, moeda(l.ANTECIPADO))))))),
        h("div", { class: "barra", style: "margin-top:12px" }, h("button", { class: "btn primario", onclick: async () => {
          const ruins = ed.filter(({ i }) => i.value.trim() && num(i.value) == null).map(({ l }) => l.NOME); if (ruins.length) return aviso("Valor inválido para: " + ruins.join(", "), "erro");
          const ops = [], rem = [];
          ed.forEach(({ l, i }) => { const v = num(i.value), id = `${a}_${parc}_${l.id}`; if (v == null || v <= 0) { if (l.VALOR) rem.push(id); } else if (r2(v) !== r2(l.VALOR || 0)) ops.push({ col: "decimo_fechado", id, dados: { ano: a, parcela: parc, func_id: l.id, valor: r2(v) } }); });
          try { if (ops.length) await fb.lote(ops); if (rem.length) await fb.removeVarios("decimo_fechado", rem); aviso("Valores salvos."); desenha(); } catch (e) { aviso("Não salvou: " + ctx.msgErro(e), "erro"); } } }, `💾 Salvar valores da ${nome}`)));
    };
    emp.addEventListener("change", pinta2); pinta2();
    const lanc = base.filter(l => l.VALOR).map(l => ({ ...l, "A PAGAR": r2(l.VALOR - l.ANTECIPADO) })), sem = base.filter(l => l.ANTECIPADO && !l.VALOR).map(l => l.NOME), neg = lanc.filter(l => l["A PAGAR"] < 0).map(l => l.NOME);
    return h("div", {}, h("div", { class: "caixa" }, `Lance aqui o valor da ${nome} que veio da contabilidade (holerite). O sistema mostra o que já foi antecipado (${Q.PARC[parc]}) e calcula o que falta pagar. Pode digitar com vírgula (1.043,50). Ou use “Ler PDFs dos recibos” abaixo para preencher sozinho.`),
      pdfPainel(parc, a, nome, base),
      h("div", { class: "barra" }, campo("Empresa", emp)), area,
      sem.length > 0 && h("div", { class: "caixa aviso-amarelo" }, "Têm antecipação, mas ainda sem valor do holerite: " + sem.join(", ")),
      lanc.length ? h("div", {}, h("h3", {}, `A pagar — ${nome}`), tabela(["NOME", "EMPRESA", "VALOR", "ANTECIPADO", "DATA ANTECIPAÇÃO", "A PAGAR"], lanc, (c, v) => ["VALOR", "ANTECIPADO", "A PAGAR"].includes(c) ? moeda(v) : v),
        neg.length > 0 && h("div", { class: "caixa aviso-amarelo" }, "Atenção: antecipação maior que o valor do holerite (A pagar negativo): " + neg.join(", ")),
        resumoTab(totEmp(lanc, "A PAGAR"), "Total a pagar por empresa"),
        h("button", { class: "btn primario", onclick: async () => { try { await baixar(await decimoFechadoExcel(parc, lanc), `Decimo_Terceiro_${a}_${parc}a_parcela.xlsx`); } catch (e) { aviso(e.message, "erro"); } } }, `⬇ Baixar Excel da ${nome}`)) : h("p", { class: "mudo" }, "Nenhum valor lançado ainda."));
  }

  // ---------- leitura dos PDFs de recibo do 13º (contabilidade) ----------
  function pdfPainel(parc, a, nome, base) {
    const arq = h("input", { type: "file", accept: "application/pdf", multiple: true }), saida = h("div"), ids = new Set(base.map(l => l.id)), funcs = D.fs.filter(f => ids.has(f.id));
    arq.addEventListener("change", async () => {
      if (!arq.files.length) return pinta(saida, null);
      pinta(saida, h("p", { class: "mudo" }, "Lendo os PDFs…"));
      const recs = [], erros = [];
      try { const lib = await PR.carregaPdf(); for (const f of arq.files) { const r = PR.ler13(await PR.textoPaginas(lib, await f.arrayBuffer())); if (!r.length) erros.push(`${f.name}: não encontrei recibos de 13º neste PDF (ele precisa ter texto, não ser foto).`); recs.push(...r); } }
      catch (e) { return pinta(saida, h("div", { class: "caixa erro" }, "Não consegui ler: " + e.message)); }
      const cas = PR.casar(recs, funcs), certos = cas.filter(c => c.func && c.parcela === parc);
      pinta(saida, erros.map(e => h("div", { class: "caixa aviso-amarelo" }, e)), cas.length > 0 && h("div", {},
        h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Nome no PDF", "Funcionário no sistema", "Valor (total líquido)", "Situação"].map(c => h("th", {}, c)))),
          h("tbody", {}, cas.map(c => h("tr", {}, h("td", {}, c.nome), h("td", {}, c.func ? c.func.nome : "—"), h("td", { class: "dir" }, moeda(c.liquido)),
            h("td", {}, c.func && c.parcela === parc ? `ok (${c.como})` : c.func ? `PDF é da ${c.parcela}ª parcela` : "não encontrado")))))),
        h("p", { class: "mudo" }, "Valor lido = TOTAL LÍQUIDO do recibo (já inclui horas extras/adicional noturno, se houver)."),
        h("div", { class: "barra" }, h("button", { class: "btn primario", disabled: !certos.length, onclick: async ev => {
          const bt = ev.currentTarget; bt.disabled = true;
          try { await fb.lote(certos.map(c => ({ col: "decimo_fechado", id: `${a}_${parc}_${c.func.id}`, dados: { ano: a, parcela: parc, func_id: c.func.id, valor: r2(c.liquido) } }))); aviso(`${certos.length} valor(es) da ${nome} lançado(s) a partir do PDF.`); desenha(); }
          catch (e) { aviso("Não gravou: " + ctx.msgErro(e), "erro"); bt.disabled = false; } } }, `✅ Aplicar ${certos.length} valor(es) na ${nome}`))));
    });
    return h("details", { class: "caixa" }, h("summary", {}, h("b", {}, "📄 Ler PDFs dos recibos da contabilidade (preenche sozinho)")), h("p", { class: "mudo" }, "Envie os PDFs (pode ser um por empresa)."), arq, saida);
  }
  ano.addEventListener("change", desenha);
  el.append(h("div", { class: "barra" }, campo("Ano", ano)), abas, corpo); desenha();
}
