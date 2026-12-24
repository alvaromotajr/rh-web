import { pinta, h, campo, aviso, confirma, moeda, opcoes } from "../util.js";
import * as fb from "../fb.js";
import * as R from "../regras.js";
import * as P from "../pagamento.js";
import { carregaD } from "../basepag.js";
import { seletorCompetencia, estado, escolheFunc, tabelaSel } from "../ui.js";
import { adiantExcel, baixar } from "../excel.js";

const MES_REF = ["JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"];

export async function render(el, ctx) {
  el.append(h("h2", {}, "Adiantamento salarial"));
  if (!ctx.verSalario) { el.append(h("div", { class: "caixa erro" }, "Esta tela mostra salários. Peça ao administrador a permissão “pode ver salário”.")); return; }
  const area = h("div"), dataPag = h("input", { type: "date" }), mesRef = h("input", { placeholder: "OUTUBRO/2026" });
  let D = null, ultimoFora = null;
  const porId = () => Object.fromEntries(D.fs.map(f => [f.id, f]));

  async function monta() {
    pinta(area, h("p", { class: "mudo" }, "Carregando…"));
    D = await carregaD(ctx, estado.ano, estado.mes);
    const g = await fb.pega("adiant_gerado", D.c).catch(() => null);
    dataPag.value = g?.data_pag || ""; mesRef.value = g?.mes_ref || "";
    ultimoFora = null; mostra();
  }
  async function gerar() {
    if (!dataPag.value) return aviso("Informe a data de pagamento.", "erro");
    if (D.adiant.length && !(await confirma("Já existe adiantamento nesta competência. Gerar de novo refaz a lista (retiradas e inclusões manuais serão refeitas). Continuar?", "Gerar de novo"))) return;
    const { linhas, fora } = P.gerarAdiantamento(D, estado.ano, estado.mes, dataPag.value), pf = porId();
    try {
      if (D.adiant.length) await fb.removeVarios("adiantamentos", D.adiant.map(a => a.id));
      await fb.lote([...linhas.map(l => ({ col: "adiantamentos", id: `${D.c}_${l.func_id}`, dados: { ...l, unidade: pf[l.func_id]?.unidade || "" } })),
        { col: "adiant_gerado", id: D.c, dados: { competencia: D.c, data_pag: dataPag.value, mes_ref: mesRef.value } }]);
      aviso(`Adiantamento gerado para ${linhas.length} pessoa(s).`);
      await monta(); ultimoFora = fora; mostra();
    } catch (e) { aviso("Não gerou: " + ctx.msgErro(e), "erro"); }
  }
  function mostra() {
    const pf = porId(), dsc = P.descontosMes(D, D.c, "adiant"), linhas = D.adiant.map(a => ({ ...a, f: pf[a.func_id] || {} })).filter(l => l.f.nome)
      .sort((a, b) => (a.f.empresa || "").localeCompare(b.f.empresa || "", "pt-BR") || a.f.nome.localeCompare(b.f.nome, "pt-BR"));
    const mostrarDesc = linhas.some(l => dsc[l.func_id]);
    const antAvisos = D.parcelas.filter(p => p.competencia === D.c && p.destino === "adiant").map(p => { const a = D.antecs.find(x => x.id === p.antec_id), f = a && pf[a.func_id]; return f ? `⚠ Descontar antecipação no adiantamento: ${f.nome} — ${moeda(p.valor)} (${a.tipo}). Aparece na coluna DESC. ANTECIPAÇÃO (não vai para a folha).` : null; }).filter(Boolean);
    const tab = tabelaSel([{ t: "Nome", f: l => l.f.nome }, { t: "Empresa", f: l => l.f.empresa }, { t: "Salário base", f: l => moeda(l.f.salario) }, { t: "%", f: l => Math.round(l.pct * 100) },
      { t: "Adiantamento", f: l => moeda(l.valor) }, ...(mostrarDesc ? [{ t: "Desc. antecipação", f: l => moeda(dsc[l.func_id] || 0) }, { t: "Valor a pagar", f: l => moeda(P.r2(l.valor - (dsc[l.func_id] || 0))) }] : [])], linhas,
      { vazio: "Adiantamento ainda não gerado nesta competência. Na folha, a coluna ADIANT fica em branco até gerar." });
    const resumo = {}; linhas.forEach(l => { resumo[l.f.empresa] = P.r2((resumo[l.f.empresa] || 0) + l.valor - (dsc[l.func_id] || 0)); });
    const baixa = h("button", { class: "btn primario", onclick: async ev => {
      const bt = ev.currentTarget; bt.disabled = true;
      try {
        const [a, m] = [estado.ano, estado.mes], g = dataPag.value ? R.brData(dataPag.value) : "";
        await baixar(await adiantExcel(linhas.map(l => ({ nome: l.f.nome, salario: +l.f.salario || 0, empresa: l.f.empresa, valor: l.valor, desc: dsc[l.func_id] || 0 })), { dataPag: g, mesRef: mesRef.value, mostrarDesc }), `Adiantamento_Salarial_${a}-${String(m).padStart(2, "0")}.xlsx`);
      } catch (e) { aviso(e.message, "erro"); }
      bt.disabled = false;
    } }, "⬇ Baixar Excel do adiantamento");
    pinta(area, 
      antAvisos.map(t => h("div", { class: "caixa aviso-amarelo" }, t)),
      ultimoFora?.length > 0 && h("div", { class: "caixa" }, "Ficaram de fora: " + ultimoFora.map(([n, m]) => `${n} (${m})`).join("; ")),
      tab.el,
      linhas.length > 0 && h("div", { class: "barra", style: "margin-top:12px" }, h("button", { class: "btn perigo", onclick: async () => {
        const sel = tab.marcados(); if (!sel.length) return aviso("Marque quem retirar.", "erro");
        await fb.removeVarios("adiantamentos", sel.map(l => l.id)); aviso("Retirado(s)."); monta(); } }, "🗑 Retirar marcados desta competência"), baixa),
      linhas.length > 0 && h("div", {}, h("h3", {}, "Resumo por empresa"), h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, "Empresa"), h("th", {}, "Total"))),
        h("tbody", {}, Object.entries(resumo).sort().map(([e, v]) => h("tr", {}, h("td", {}, e), h("td", {}, moeda(v))))))),
      h("details", { class: "caixa", style: "margin-top:14px" }, h("summary", {}, "Incluir alguém que ficou de fora"), incluir())),
      h("details", { class: "caixa" }, h("summary", {}, "Percentuais diferentes de " + P.par(D, "folha.adiant_pct") + "%"), excecoes()));
  }
  function incluir() {
    const pe = escolheFunc(D.fs.filter(f => !f.demissao && f.empresa));
    return h("div", {}, pe.el, h("div", { class: "barra", style: "margin-top:10px" }, h("button", { class: "btn", onclick: async () => {
      const f = pe.valor(); if (!f) return aviso("Escolha o funcionário.", "erro");
      const pct = D.excecoes[f.id] ?? P.par(D, "folha.adiant_pct") / 100;
      await fb.salva("adiantamentos", `${D.c}_${f.id}`, { competencia: D.c, func_id: f.id, unidade: f.unidade || "", pct, valor: P.valorAdiant(f.salario, pct) }, false);
      aviso(`${f.nome} incluído(a).`); monta(); } }, "Incluir no adiantamento")));
  }
  function excecoes() {
    const pe = escolheFunc(D.fs.filter(f => !f.demissao && f.empresa)), pct = h("input", { type: "number", min: 0, max: 100, step: 5, value: 50 }), pf = porId();
    const lista = Object.entries(D.excecoes);
    return h("div", {}, h("p", { class: "mudo" }, "Vale para os próximos adiantamentos gerados (não muda o que já foi gerado)."), pe.el,
      h("div", { class: "grade", style: "margin-top:10px" }, campo("Percentual (%)", pct)),
      h("div", { class: "barra", style: "margin-top:10px" }, h("button", { class: "btn", onclick: async () => {
        const f = pe.valor(); if (!f) return aviso("Escolha o funcionário.", "erro");
        await fb.salva("adiant_excecoes", f.id, { func_id: f.id, pct: +pct.value / 100 }, false); aviso("Percentual definido."); monta(); } }, "Definir percentual")),
      lista.length ? h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, "Nome"), h("th", {}, "%"), h("th", {}, ""))),
        h("tbody", {}, lista.map(([id, p]) => h("tr", {}, h("td", {}, pf[id]?.nome || id), h("td", {}, Math.round(p * 100)),
          h("td", {}, h("button", { class: "btn", onclick: async () => { await fb.remove("adiant_excecoes", id); aviso("Voltou ao padrão."); monta(); } }, "Voltar ao padrão"))))))) : h("p", { class: "mudo" }, "Ninguém com percentual diferente."));
  }
  el.append(seletorCompetencia(monta), h("div", { class: "caixa" }, h("div", { class: "grade" }, campo("Data de pagamento", dataPag), campo("Mês de referência", mesRef)),
    h("p", { class: "mudo" }, "Fica de fora: quem está marcado como “não recebe adiantamento”, quem tem menos de 15 dias de registro e quem está afastado na data de pagamento (licença-maternidade recebe). O percentual padrão é " + "30% (ou o definido em “Percentuais diferentes”), arredondado para cima."),
    h("div", { class: "barra" }, h("button", { class: "btn primario", onclick: gerar }, "💾 Gerar e salvar adiantamento desta competência"))), area);
  monta();
}
