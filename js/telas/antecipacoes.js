import { h, campo, aviso, confirma, moeda, opcoes, br } from "../util.js";
import * as fb from "../fb.js";
import * as R from "../regras.js";
import * as P from "../pagamento.js";
import * as dados from "../dados.js";
import { escolheFunc, tabelaSel } from "../ui.js";

const TIPOS = ["1ª PARC 13º", "2ª PARC 13º", "ANTECIPAÇÃO 1/3 FERIAS", "ANTECIPAÇÃO FERIAS COMPLEMENTARES (30 DIAS)", "OUTRO"];
const TIPOS_13 = ["1ª PARC 13º", "2ª PARC 13º"];

export async function render(el, ctx) {
  el.append(h("h2", {}, "Antecipações"));
  if (!ctx.verSalario) { el.append(h("div", { class: "caixa erro" }, "Esta tela mostra valores. Peça ao administrador a permissão “pode ver salário”.")); return; }
  const [fs, ants, parcs] = await Promise.all([dados.funcionarios(ctx), fb.lista("antecipacoes"), fb.lista("antec_parcelas")]);
  const p = Object.fromEntries(fs.map(f => [f.id, f])), ativos = fs.filter(dados.ativo), area = h("div"), plano = h("div");
  const recarrega = () => { el.replaceChildren(); return render(el, ctx); };
  const pe = escolheFunc(ativos), tipo = h("select", {}, opcoes(TIPOS, "", "Selecione")), outro = h("input", { placeholder: "Especifique o tipo" }),
    data = h("input", { type: "date" }), valor = h("input", { type: "number", step: "0.01", min: 0 });

  el.append(h("div", { class: "caixa" }, pe.el, h("div", { class: "grade", style: "margin-top:10px" }, campo("Tipo", tipo), campo("Se “Outro”, qual?", outro), campo("Data", data), campo("Valor (R$)", valor)),
    h("div", { class: "barra", style: "margin-top:10px" }, h("button", { class: "btn primario", onclick: async () => {
      const f = pe.valor(), t = tipo.value === "OUTRO" ? outro.value.trim().toUpperCase() : tipo.value;
      if (!f || !t || !data.value || !(+valor.value > 0)) return aviso("Informe funcionário, tipo, data e valor.", "erro");
      const id = await fb.adiciona("antecipacoes", { func_id: f.id, tipo: t, data: data.value, valor: P.r2(+valor.value) });
      aviso(`Antecipação registrada para ${f.nome}.` + (TIPOS_13.includes(t) ? "" : " Agora defina como será descontada.")); sessionStorage.setItem("rh_plano", id); recarrega(); } }, "Registrar antecipação")),
    h("p", { class: "mudo" }, "As antecipações de 13º (1ª e 2ª parcela) serão descontadas na tela do 13º salário (etapa 4). As outras você programa abaixo: em quantas parcelas e em qual pagamento (Adiantamento ou Pagamento de salário). Não aparece na folha.")));

  const lista = ants.filter(a => p[a.func_id]).sort((a, b) => p[a.func_id].nome.localeCompare(p[b.func_id].nome, "pt-BR") || a.data.localeCompare(b.data));
  const tab = tabelaSel([{ t: "Nome", f: a => p[a.func_id].nome }, { t: "Tipo", f: a => a.tipo }, { t: "Data", f: a => br(a.data) }, { t: "Valor", f: a => moeda(a.valor) },
    { t: "Plano", f: a => TIPOS_13.includes(a.tipo) ? "13º" : h("button", { class: "btn", onclick: () => abrePlano(a) }, parcs.some(x => x.antec_id === a.id) ? "Ver/editar plano" : "Programar desconto") }], lista, { vazio: "Nenhuma antecipação lançada." });
  el.append(tab.el, lista.length > 0 && h("div", { class: "barra", style: "margin-top:12px" }, h("button", { class: "btn perigo", onclick: async () => {
    const s = tab.marcados(); if (!s.length) return aviso("Marque o que excluir.", "erro");
    if (!(await confirma(`Excluir ${s.length} antecipação(ões) e os planos de desconto delas?`, "Excluir"))) return;
    await fb.removeVarios("antec_parcelas", parcs.filter(x => s.some(a => a.id === x.antec_id)).map(x => x.id)); await fb.removeVarios("antecipacoes", s.map(a => a.id)); aviso("Excluído(s)."); recarrega(); } }, "🗑 Excluir marcados")), plano);

  function abrePlano(a) {
    const salvo = parcs.filter(x => x.antec_id === a.id).sort((x, y) => x.competencia.localeCompare(y.competencia) || x.destino.localeCompare(y.destino));
    const hoje = R.hojeISO(), prox = P.compMais(hoje.slice(0, 7), 1);
    let linhas = salvo.length ? salvo.map(x => [x.destino, x.competencia, x.valor]) : P.sugerirParcelas(a.valor, 2, prox);
    const n = h("input", { type: "number", min: 1, max: 12, value: Math.max(salvo.length, 2) }), box = h("div"), soma = h("p");
    const meses = () => Array.from({ length: 16 }, (_, i) => P.compMais(hoje.slice(0, 7), i - 1));
    const desenha = () => {
      const rows = linhas.map((l, i) => ({ d: h("select", {}, h("option", { value: "adiant", selected: l[0] === "adiant" }, "Adiantamento"), h("option", { value: "salario", selected: l[0] === "salario" }, "Pagamento de salário")),
        c: h("select", {}, [...new Set([...meses(), l[1]])].sort().map(m => h("option", { value: m, selected: m === l[1] }, R.compBr(m)))), v: h("input", { type: "number", step: "0.01", class: "num", value: l[2] }) }));
      const le = () => linhas = rows.map(r => [r.d.value, r.c.value, +r.v.value || 0]);
      const conf = () => { le(); const s = P.r2(linhas.reduce((t, l) => t + l[2], 0)), f = P.r2(a.valor - s); soma.textContent = `Parcelas somam ${moeda(s)}` + (Math.abs(f) < 0.01 ? " ✔" : ` — ${f > 0 ? "falta" : "passou"} ${moeda(Math.abs(f))}.`); soma.className = Math.abs(f) < 0.01 ? "" : "erro-texto"; };
      rows.forEach(r => [r.d, r.c, r.v].forEach(x => x.addEventListener("input", conf)));
      box.replaceChildren(h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Pagamento", "Mês", "Valor", ""].map(x => h("th", {}, x)))),
        h("tbody", {}, rows.map((r, i) => h("tr", {}, h("td", {}, r.d), h("td", {}, r.c), h("td", {}, r.v), h("td", {}, h("button", { class: "btn", onclick: () => { le(); linhas.splice(i, 1); desenha(); } }, "✕"))))))),
        h("button", { class: "btn", style: "margin-top:8px", onclick: () => { le(); linhas.push(["adiant", prox, 0]); desenha(); } }, "+ parcela"));
      conf();
    };
    desenha();
    plano.replaceChildren(h("div", { class: "caixa" }, h("h3", {}, `Plano de desconto — ${p[a.func_id].nome} (${moeda(a.valor)})`),
      h("div", { class: "barra" }, campo("Em quantas parcelas?", n), h("button", { class: "btn", onclick: () => { linhas = P.sugerirParcelas(a.valor, Math.max(1, Math.min(12, +n.value || 2)), prox); desenha(); } }, "Sugerir divisão (editável)")), box, soma,
      h("div", { class: "barra", style: "margin-top:10px" }, h("button", { class: "btn primario", onclick: async () => {
        const v = linhas.filter(l => l[2] > 0), s = P.r2(v.reduce((t, l) => t + l[2], 0));
        if (!v.length) return aviso("Informe ao menos uma parcela.", "erro");
        if (Math.abs(s - a.valor) > 0.01) return aviso(`As parcelas somam ${moeda(s)}, mas a antecipação é de ${moeda(a.valor)}.`, "erro");
        await fb.removeVarios("antec_parcelas", salvo.map(x => x.id));
        await fb.lote(v.map(l => ({ col: "antec_parcelas", id: fb.novoId("antec_parcelas"), dados: { antec_id: a.id, destino: l[0], competencia: l[1], valor: P.r2(l[2]) } })));
        aviso("Plano salvo. Vai aparecer sozinho no adiantamento / pagamento de salário do mês escolhido."); recarrega(); } }, "💾 Salvar plano de desconto"))));
    plano.scrollIntoView?.({ behavior: "smooth" });
  }
  // descontos programados
  const prog = parcs.filter(x => { const a = ants.find(y => y.id === x.antec_id); return a && p[a.func_id]; }).sort((a, b) => a.competencia.localeCompare(b.competencia));
  if (prog.length) el.append(h("h3", {}, "Descontos programados"), h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Nome", "Pagamento", "Mês", "Valor"].map(x => h("th", {}, x)))),
    h("tbody", {}, prog.map(x => { const a = ants.find(y => y.id === x.antec_id); return h("tr", {}, h("td", {}, p[a.func_id].nome), h("td", {}, P.DESTINOS[x.destino]), h("td", {}, R.compBr(x.competencia)), h("td", {}, moeda(x.valor))); })))));
  const aberto = sessionStorage.getItem("rh_plano"); if (aberto) { sessionStorage.removeItem("rh_plano"); const a = ants.find(x => x.id === aberto); if (a && !TIPOS_13.includes(a.tipo)) abrePlano(a); }
}
