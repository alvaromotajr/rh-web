import { pinta, h, campo, aviso, opcoes, br } from "../util.js";
import * as fb from "../fb.js";
import * as dados from "../dados.js";
import * as R from "../regras.js";
import * as Q from "../plr.js";
import { compMais } from "../pagamento.js";
import { seletorCompetencia, estado } from "../ui.js";

export async function render(el, ctx) {
  el.append(h("h2", {}, "Avaliação mensal"));
  const [fs, crit, cad] = await Promise.all([dados.funcionarios(ctx), fb.lista("criterios_avaliacao"), dados.cadastros()]);
  const unidades = ctx.admin ? cad.unidades.map(u => u.nome) : ctx.eu.unidades;
  if (!unidades.length) { el.append(h("div", { class: "caixa aviso-amarelo" }, "Nenhuma unidade liberada para você lançar avaliação. Peça ao administrador.")); return; }
  const selUni = h("select", {}, opcoes(unidades, unidades[0], null)), area = h("div");
  selUni.addEventListener("change", () => monta());

  async function monta() {
    pinta(area, h("p", { class: "mudo" }, "Carregando…"));
    const { ano, mes } = estado, ym = `${ano}-${String(mes).padStart(2, "0")}`, unidade = selUni.value;
    const pessoas = Q.funcionariosDoMes(fs, unidade, ano, mes);
    if (!pessoas.length) return pinta(area, h("p", { class: "mudo" }, "Nenhum funcionário nesta unidade neste mês."));
    const vig = Q.criteriosVigentes(crit, ano, mes), siglas = vig.map(c => c.sigla);
    if (!siglas.length) return pinta(area, h("div", { class: "caixa aviso-amarelo" }, "Nenhum critério de avaliação vigente neste semestre. O administrador cadastra em PLR do semestre → Critérios."));
    const [avs, afs] = await Promise.all([fb.lista("avaliacoes", [["ym", "==", ym], ["unidade", "==", unidade]]), dados.consulta("afastamentos", ctx).catch(() => [])]);
    const porF = Object.fromEntries(avs.map(a => [a.func_id, a]));
    const [ini, fim] = [ym + "-01", `${ym}-${String(R.ultimoDiaMes(ano, mes)).padStart(2, "0")}`];
    const afastado = new Set(afs.filter(a => a.inicio <= fim && (a.retorno ? R.addDias(a.retorno, -1) : "9999-12-31") >= ini).map(a => a.func_id));
    let faltas = null;
    if (ctx.pode("faltas")) { try { const l = [...await dados.consulta("faltas", ctx, [["comp", "==", R.comp(ano, mes)]]), ...await dados.consulta("faltas", ctx, [["comp", "==", compMais(R.comp(ano, mes), 1)]]).catch(() => [])]; faltas = {}; l.filter(x => x.data >= ini && x.data <= fim).forEach(x => { faltas[x.func_id] = (faltas[x.func_id] || 0) + (+x.minutos || 0); }); } catch { faltas = null; } }
    const ed = pessoas.map(f => ({ f, ins: Object.fromEntries(siglas.map(s => [s, h("input", { type: "number", min: 0, max: 10, step: 0.5, class: "num", style: "width:70px", value: porF[f.id]?.notas?.[s] ?? "" })])), obs: h("input", { value: porF[f.id]?.obs || "", style: "min-width:200px" }) }));
    const res = f => { const v = siglas.map(s => { const x = ed.find(e => e.f === f).ins[s].value; return x === "" ? null : +x; }); const m = Q.mediaMes(v); return [v.filter(x => x != null).length, m]; };
    pinta(area, h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Colaborador", "Admissão", "Turno", faltas && "Faltas no mês", ...siglas, "Considerações"].filter(Boolean).map(c => h("th", {}, c)))),
      h("tbody", {}, ed.map(({ f, ins, obs }) => h("tr", {}, h("td", {}, (afastado.has(f.id) ? "🏥 " : "") + f.nome), h("td", {}, br(f.admissao)), h("td", {}, f.turno || ""), faltas && h("td", {}, R.minHHMM(faltas[f.id] || 0)),
        siglas.map(s => h("td", {}, ins[s])), h("td", {}, obs)))))),
      afastado.size > 0 && h("p", { class: "mudo" }, "🏥 = esteve afastado(a) em algum dia deste mês. Avalie só se fizer sentido."),
      h("p", { class: "mudo" }, "Notas de 0 a 10 (aceita meio ponto). Deixe em branco o critério que não foi avaliado: ele não entra na média."),
      h("div", { class: "barra" }, h("button", { class: "btn primario", onclick: async () => {
        const ops = [], rem = [], erros = [];
        for (const { f, ins, obs } of ed) {
          const notas = {};
          for (const s of siglas) { const v = ins[s].value; if (v === "") continue; if (+v < 0 || +v > 10) { erros.push(`${f.nome}: as notas vão de 0 a 10.`); break; } notas[s] = +v; }
          const id = Q.idAval(ano, mes, f.id), antigo = porF[f.id], restantes = Object.fromEntries(Object.entries(antigo?.notas || {}).filter(([s]) => !siglas.includes(s)));   // notas de critérios que já saíram de vigência ficam
          const todas = { ...restantes, ...notas }, texto = obs.value.trim();
          if (!Object.keys(todas).length && !texto) { if (antigo) rem.push(id); continue; }
          ops.push({ col: "avaliacoes", id, dados: { func_id: f.id, ano, mes, ym, semestre: `${ano}-${mes <= 6 ? 1 : 2}`, unidade: f.unidade || "", notas: todas, obs: texto } });
        }
        if (erros.length) return aviso(erros.join("; "), "erro");
        try { if (ops.length) await fb.lote(ops); if (rem.length) await fb.removeVarios("avaliacoes", rem); aviso("Avaliação do mês salva."); monta(); } catch (e) { aviso("Não salvou: " + ctx.msgErro(e), "erro"); }
      } }, "💾 Salvar avaliação do mês")),
      h("h3", {}, "Resultado do mês (o que está salvo)"),
      h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Colaborador", "Critérios avaliados", "Pont. Média"].map(c => h("th", {}, c)))),
        h("tbody", {}, pessoas.map(f => { const notas = porF[f.id]?.notas || {}, v = siglas.map(s => notas[s] ?? null), m = Q.mediaMes(v); return h("tr", {}, h("td", {}, f.nome), h("td", {}, v.filter(x => x != null).length), h("td", {}, m == null ? "" : `${Q.faixaEmoji(m)} ${(m * 100).toFixed(1)}%`)); })))),
      h("details", { class: "caixa" }, h("summary", {}, "Legenda dos critérios e das cores"), vig.map(c => h("p", {}, h("b", {}, `${c.sigla} — ${c.nome}: `), c.descricao || "")), h("p", {}, "🟢 90% a 100% • 🔵 80% a 89% • 🟣 70% a 79% • 🟠 60% a 69% • 🟡 50% a 59% • 🔴 abaixo de 50%")));
  }
  el.append(seletorCompetencia(monta), h("div", { class: "barra" }, campo("Unidade", selUni)), area);
  monta();
}
