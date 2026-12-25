import { pinta, h, campo, aviso, confirma, opcoes, br, ordena } from "../util.js";
import * as fb from "../fb.js";
import * as dados from "../dados.js";
import * as R from "../regras.js";
import { escolheFunc, tabelaSel } from "../ui.js";

const TIPOS = ["INSS (auxílio-doença)", "INSS (acidente de trabalho)", "Licença-maternidade", "Licença sem vencimento", "Outro"];
const ultimo = a => a.retorno ? R.addDias(a.retorno, -1) : "9999-12-31";

export async function render(el, ctx) {
  el.append(h("h2", {}, "Afastamentos"));
  const [fs, lista] = await Promise.all([dados.funcionarios(ctx), dados.consulta("afastamentos", ctx)]);
  const p = Object.fromEntries(fs.map(f => [f.id, f])), recarrega = () => { el.replaceChildren(); return render(el, ctx); };
  const pe = escolheFunc(fs.filter(dados.ativo)), tipo = h("select", {}, opcoes(TIPOS, TIPOS[0], null)), ini = h("input", { type: "date" }), prev = h("input", { type: "date" }), obs = h("input");
  el.append(h("div", { class: "caixa" }, h("p", { class: "mudo" }, "Registre quem está afastado (INSS ou outro tipo). Ao lançar falta, hora extra, atestado ou férias nesse período, o sistema avisa."), pe.el,
    h("div", { class: "grade", style: "margin-top:10px" }, campo("Tipo", tipo), campo("Início do afastamento", ini), campo("Retorno previsto (opcional)", prev), campo("Observação (opcional)", obs)),
    h("div", { class: "barra", style: "margin-top:10px" }, h("button", { class: "btn primario", onclick: async () => {
      const f = pe.valor(); if (!f) return aviso("Escolha o funcionário.", "erro"); if (!ini.value) return aviso("Informe a data de início.", "erro");
      if (prev.value && prev.value <= ini.value) return aviso("O retorno previsto precisa ser depois do início.", "erro");
      const fimNovo = prev.value || "9999-12-31";
      if (lista.some(a => a.func_id === f.id && a.inicio <= fimNovo && ultimo(a) >= ini.value)) return aviso("Já existe um afastamento que coincide com esse período. Registre o retorno do anterior primeiro.", "erro");
      try { await fb.adiciona("afastamentos", { func_id: f.id, unidade: f.unidade || "", tipo: tipo.value, inicio: ini.value, retorno_previsto: prev.value || null, retorno: null, obs: obs.value.trim() }); aviso("Afastamento registrado. Lançamentos nesse período passam a gerar aviso."); recarrega(); } catch (e) { aviso("Não salvou: " + ctx.msgErro(e), "erro"); } } }, "💾 Registrar afastamento"))));
  const ls = ordena(lista.filter(a => p[a.func_id]), a => (a.retorno ? "1" : "0") + (9e15 - Date.parse(a.inicio)));
  const tab = tabelaSel([{ t: "Nome", f: a => p[a.func_id].nome }, { t: "Unidade", f: a => a.unidade || "" }, { t: "Tipo", f: a => a.tipo }, { t: "Início", f: a => br(a.inicio) }, { t: "Retorno previsto", f: a => br(a.retorno_previsto) },
    { t: "Retornou em", f: a => a.retorno ? br(a.retorno) : "em aberto" }, { t: "Obs.", f: a => a.obs || "" }], ls, { vazio: "Nenhum afastamento registrado." });
  const ret = h("input", { type: "date" });
  el.append(h("h3", {}, "Afastamentos registrados"), tab.el);
  if (ls.length) el.append(h("div", { class: "caixa", style: "margin-top:12px" }, h("p", { class: "mudo" }, "Marque UM afastamento acima para registrar o retorno, reabrir ou excluir."), campo("Data de retorno ao trabalho (1º dia de volta)", ret),
    h("div", { class: "barra", style: "margin-top:10px" },
      h("button", { class: "btn primario", onclick: async () => { const s = tab.marcados(); if (s.length !== 1) return aviso("Marque um afastamento.", "erro"); if (!ret.value) return aviso("Informe a data de retorno.", "erro");
        if (ret.value <= s[0].inicio) return aviso("O retorno precisa ser depois do início do afastamento.", "erro"); await fb.salva("afastamentos", s[0].id, { retorno: ret.value }); aviso("Retorno registrado."); recarrega(); } }, "✅ Registrar retorno"),
      h("button", { class: "btn", onclick: async () => { const s = tab.marcados(); if (s.length !== 1) return aviso("Marque um afastamento.", "erro"); await fb.salva("afastamentos", s[0].id, { retorno: null }); aviso("Afastamento reaberto."); recarrega(); } }, "↩ Reabrir (apagar retorno)"),
      h("button", { class: "btn perigo", onclick: async () => { const s = tab.marcados(); if (s.length !== 1) return aviso("Marque um afastamento.", "erro"); if (await confirma("Excluir este registro?", "Excluir")) { await fb.remove("afastamentos", s[0].id); recarrega(); } } }, "🗑 Excluir registro"))));
}
