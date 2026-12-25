// Junta os dados que a folha, o adiantamento e o pagamento precisam (competência escolhida) no formato do pagamento.js.
import * as fb from "./fb.js";
import * as dados from "./dados.js";
import * as R from "./regras.js";
import { compMais } from "./pagamento.js";
import * as Q from "./plr.js";

export async function carregaD(ctx, ano, mes) {
  const c = R.comp(ano, mes), c2 = compMais(c, 1), sc = x => dados.consulta(x[0], ctx, x[1]).catch(() => []);
  const [fs, sig, f1, f2, he, vt, vr, ferias, afast, convenio, coop, par, exc, antecs, parcelas, avulsos, reemb, salarios, adiant, plr] = await Promise.all([
    dados.funcionarios(ctx), fb.lista("sigiloso"),
    sc(["faltas", [["comp", "==", c]]]), sc(["faltas", [["comp", "==", c2]]]), sc(["horas_extras", [["comp", "==", c]]]),
    sc(["vt", [["competencia", "==", c]]]), sc(["vr", [["competencia", "==", c]]]), sc(["ferias", []]), sc(["afastamentos", []]),
    fb.lista("convenio").catch(() => []), fb.lista("coparticipacao").catch(() => []), fb.lista("parametros").catch(() => []),
    fb.lista("adiant_excecoes").catch(() => []), fb.lista("antecipacoes").catch(() => []), fb.lista("antec_parcelas").catch(() => []),
    fb.lista("avulsos").catch(() => []), fb.lista("reembolsos").catch(() => []),
    fb.lista("salarios", [["competencia", "==", c]]).catch(() => []), fb.lista("adiantamentos", [["competencia", "==", c]]).catch(() => []),
    fb.lista("plr_folha", [["competencia", "==", c]]).catch(() => [])]);
  const s = Object.fromEntries(sig.map(x => [x.id, x]));
  const p = {}; par.forEach(x => { try { p[x.chave || x.id] = JSON.parse(x.valor); } catch { p[x.chave || x.id] = x.valor; } });
  const D0 = { par: p }, mp = Q.mesesPagtoPlr(D0);
  let plrAuto = [];
  if (mp.includes(mes)) {   // mês em que o PLR entra na folha: calcula pelas avaliações (o que foi lançado à mão vale no lugar)
    const sems = [];
    if (mes === mp[0]) sems.push([ano, 1]); if (mes === mp[1]) sems.push([ano - 1, 2]);
    const [crit, ...avs] = await Promise.all([fb.lista("criterios_avaliacao").catch(() => []), ...sems.map(([a, s]) => fb.lista("avaliacoes", [["semestre", "==", `${a}-${s}`]]).catch(() => []))]);
    const val = Q.pagamentoDoMes({ fs: fs.map(f => ({ ...f })), avals: avs.flat(), crit, par: p }, ano, mes);
    plrAuto = Object.entries(val).filter(([id]) => !plr.some(x => x.func_id === id)).map(([id, v]) => ({ competencia: c, func_id: id, valor: v }));
  }
  return { c, fs: fs.map(f => ({ ...f, salario: s[f.id]?.salario ?? 0, bonif_fixa: s[f.id]?.bonif_fixa ?? 0 })), faltas: [...f1, ...f2], he, vt, vr, ferias, afast, convenio, coop,
    adiant, excecoes: Object.fromEntries(exc.map(e => [e.id, +e.pct])), antecs, parcelas, avulsos, reemb, salarios, plr: [...plr, ...plrAuto], par: p };
}
// Só as empresas que existem de verdade (ordem alfabética)
export const empresasDe = D => [...new Set(D.fs.map(f => f.empresa).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
