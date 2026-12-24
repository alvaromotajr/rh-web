import { h, campo, aviso, confirma, ordena, moeda } from "../util.js";
import * as fb from "../fb.js";
import * as dados from "../dados.js";
import * as R from "../regras.js";
import { seletorCompetencia, escolheFunc, estado } from "../ui.js";

const arred = n => Math.round(n * 100) / 100;

export async function render(el, ctx) {
  const fs = await dados.funcionarios(ctx), porId = Object.fromEntries(fs.map(f => [f.id, f])), ativos = fs.filter(dados.ativo);
  const par = await fb.pega("parametros", "vr.valor_dia").catch(() => null);
  const padrao = par ? +JSON.parse(par.valor) : 35.04;
  const compAtual = () => R.comp(estado.ano, estado.mes), idVr = (c, fid) => `${c}_${fid}`, area = h("div");
  const pessoa = escolheFunc(ativos), dias = h("input", { type: "number", min: 0, step: 1, value: 0 }), valor = h("input", { type: "number", min: 0, step: 0.5, value: padrao });
  const grava = f => fb.salva("vr", idVr(compAtual(), f.id), { competencia: compAtual(), func_id: f.id, unidade: f.unidade || "", dias: +dias.value, valor_dia: +valor.value }, false);
  const lancar = async () => { const f = pessoa.valor(); if (!f || !(+dias.value > 0)) return aviso("Escolha o funcionário e informe os dias.", "erro"); await grava(f); aviso(`VR lançado para ${f.nome}.`); pessoa.limpa(); lista(); };
  const todos = async () => {
    if (!(+dias.value > 0)) return aviso("Informe os dias.", "erro");
    if (!(await confirma(`Lançar ${dias.value} dia(s) de VR para todos os ${ativos.length} ativos?`, "Lançar"))) return;
    await fb.lote(ativos.map(f => ({ col: "vr", id: idVr(compAtual(), f.id), dados: { competencia: compAtual(), func_id: f.id, unidade: f.unidade || "", dias: +dias.value, valor_dia: +valor.value } })));
    aviso("VR lançado para todos os ativos."); lista();
  };
  async function lista() {
    const linhas = ordena(await dados.consulta("vr", ctx, [["competencia", "==", compAtual()]]), l => porId[l.func_id]?.nome || "");
    if (!linhas.length) return area.replaceChildren(h("p", { class: "mudo" }, "Nenhum VR lançado nesta competência."));
    const ed = linhas.map(l => ({ l, d: h("input", { type: "number", min: 0, step: 1, value: l.dias }), v: h("input", { type: "number", min: 0, step: 0.5, value: l.valor_dia }), x: h("input", { type: "checkbox" }) }));
    area.replaceChildren(h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Excluir", "Matrícula", "Nome", "Empresa", "Dias", "Valor por dia (R$)", "Valor do VR"].map(c => h("th", {}, c)))),
      h("tbody", {}, ed.map(({ l, d, v, x }) => { const f = porId[l.func_id] || {}, tot = h("td", {}, moeda(arred(l.dias * l.valor_dia)));
        const atualiza = () => tot.textContent = moeda(arred(d.value * v.value)); d.addEventListener("input", atualiza); v.addEventListener("input", atualiza);
        return h("tr", {}, h("td", {}, x), h("td", {}, f.matricula), h("td", {}, f.nome), h("td", {}, f.empresa), h("td", {}, d), h("td", {}, v), tot); })))),
      h("p", { class: "mudo" }, "Para corrigir um lançamento, altere os dias ou o valor por dia direto na tabela e clique em Salvar. Marque “Excluir” para remover."),
      h("div", { class: "barra" }, h("button", { class: "btn primario", onclick: async () => {
        let alt = 0, exc = 0;
        for (const { l, d, v, x } of ed) {
          if (x.checked) { await fb.remove("vr", l.id); exc++; }
          else if (+d.value !== +l.dias || arred(+v.value) !== arred(+l.valor_dia)) { await fb.salva("vr", l.id, { dias: +d.value, valor_dia: +v.value }); alt++; }
        }
        aviso(`VR salvo: ${alt} alterado(s), ${exc} excluído(s).`); lista(); } }, "💾 Salvar alterações do VR")));
  }
  el.append(h("h2", {}, "Vale refeição (VR)"), seletorCompetencia(lista), h("div", { class: "caixa" }, pessoa.el,
    h("div", { class: "grade", style: "margin-top:12px" }, campo("Dias", dias), campo("Valor por dia (R$)", valor)),
    h("div", { class: "barra", style: "margin-top:12px" }, h("button", { class: "btn primario", onclick: lancar }, "Lançar VR"), h("button", { class: "btn", onclick: todos }, "Lançar para todos os ativos"),
      ctx.admin && h("button", { class: "btn", onclick: async () => { await fb.salva("parametros", "vr.valor_dia", { chave: "vr.valor_dia", valor: JSON.stringify(+valor.value) }); aviso("Valor por dia padrão salvo."); } }, "Salvar este valor como padrão")),
    h("p", { class: "mudo" }, `Valor padrão por dia: ${moeda(padrao)}.`)), area);
  lista();
}
