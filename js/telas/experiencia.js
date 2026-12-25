import { h, campo, aviso, confirma, pinta, ordena } from "../util.js";
import * as fb from "../fb.js";
import * as dados from "../dados.js";
import * as V from "../verbas.js";
import { escolheFunc } from "../ui.js";
import { brData as br, hojeISO, diffDias } from "../regras.js";

export async function render(el, ctx) {
  el.append(h("h2", {}, "Contrato de experiência"));
  const fs = await dados.funcionarios(ctx), porId = Object.fromEntries(fs.map(f => [f.id, f])), area = h("div");
  const pessoa = escolheFunc(fs.filter(f => dados.ativo(f) && f.admissao)), dias = h("select", {}, [60, 90].map(d => h("option", { value: d }, `${d} dias`)));
  el.append(h("div", { class: "caixa" }, pessoa.el, h("div", { class: "grade" }, campo("Duração do contrato", dias)), h("div", { class: "barra" }, h("button", { class: "btn primario", onclick: async () => {
    const f = pessoa.valor(); if (!f) return aviso("Selecione o funcionário.", "erro");
    try { await fb.adiciona("experiencia", { func_id: f.id, unidade: f.unidade || "", dias: +dias.value, status1: "EM ANDAMENTO", status2: "EM ANDAMENTO" }); aviso("Contrato registrado."); pessoa.limpa(); desenha(); } catch (e) { aviso("Não registrou: " + ctx.msgErro(e), "erro"); } } }, "Registrar contrato"))), area);
  async function desenha() {
    const todos = (await dados.consulta("experiencia", ctx)).filter(x => porId[x.func_id]).map(x => ({ ...x, f: porId[x.func_id] }));
    const linhas = ordena(todos, x => x.f.admissao || "").reverse();
    if (!linhas.length) return pinta(area, h("p", { class: "mudo" }, "Nenhum contrato registrado."));
    const hoje = hojeISO(), alerta = [];
    linhas.forEach(l => { const [d1, d2] = V.datasExp(l.f.admissao, +l.dias); [[d1, l.status1], [d2, l.status2]].forEach(([d, s]) => { const n = diffDias(d, hoje); if (s === "EM ANDAMENTO" && n >= 0 && n <= 10) alerta.push(`${l.f.nome} (${br(d).slice(0, 5)})`); }); });
    const st = v => h("select", {}, V.STATUS_EXP.map(s => h("option", { selected: s === v }, s))), d_ = v => h("select", {}, [60, 90].map(d => h("option", { value: d, selected: d === +v }, d)));
    const ed = linhas.map(l => ({ s1: st(l.status1), s2: st(l.status2), dd: d_(l.dias) }));
    const datas = linhas.map(l => V.datasExp(l.f.admissao, +l.dias));
    ed.forEach((e, i) => e.dd.addEventListener("change", () => { const [a, b] = V.datasExp(linhas[i].f.admissao, +e.dd.value); datas[i] = [a, b]; c1[i].textContent = br(a); c2[i].textContent = br(b); }));
    const c1 = linhas.map((l, i) => h("td", {}, br(datas[i][0]))), c2 = linhas.map((l, i) => h("td", {}, br(datas[i][1])));
    pinta(area, alerta.length > 0 && h("div", { class: "caixa aviso-amarelo" }, "Vencem nos próximos 10 dias: " + alerta.join("; ")),
      h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Nome", "Admissão", "Cargo", "Dias", "Data 1", "Status 1", "Data 2", "Status 2", ""].map(c => h("th", {}, c)))),
        h("tbody", {}, linhas.map((l, i) => h("tr", {}, h("td", {}, l.f.nome), h("td", {}, br(l.f.admissao)), h("td", {}, l.f.cargo || ""), h("td", {}, ed[i].dd), c1[i], h("td", {}, ed[i].s1), c2[i], h("td", {}, ed[i].s2),
          h("td", {}, h("button", { class: "btn perigo", onclick: async () => { if (await confirma(`Excluir o contrato de ${l.f.nome}?`, "Excluir")) { await fb.remove("experiencia", l.id); aviso("Contrato excluído."); desenha(); } } }, "🗑"))))))),
      h("div", { class: "barra", style: "margin-top:12px" }, h("button", { class: "btn primario", onclick: async ev => {
        const bt = ev.currentTarget; bt.disabled = true;
        try { const ops = []; linhas.forEach((l, i) => { if (ed[i].s1.value !== l.status1 || ed[i].s2.value !== l.status2 || +ed[i].dd.value !== +l.dias) ops.push({ col: "experiencia", id: l.id, dados: { dias: +ed[i].dd.value, status1: ed[i].s1.value, status2: ed[i].s2.value }, mescla: true }); });
          if (!ops.length) aviso("Nada mudou."); else { await fb.lote(ops); aviso("Salvo."); desenha(); } } catch (e) { aviso("Não salvou: " + ctx.msgErro(e), "erro"); } finally { bt.disabled = false; } } }, "💾 Salvar status")));
  }
  desenha();
}
