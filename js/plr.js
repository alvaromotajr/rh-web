// Avaliação mensal, PLR do semestre e 13º salário. Só contas (portadas de plr.py e verbas.py do sistema antigo).
// arredondamento idêntico ao round() do Python (olha o valor exato em binário)
const r2 = n => { const x = Number((+n || 0).toFixed(2)); return x === 0 ? 0 : x; };

export const PADRAO = {
  "plr.tabela": [[0.0, 0.0], [50.0, 125.0], [70.0, 200.0], [80.0, 237.5], [90.0, 250.0]], "plr.bonus_assiduidade": 50.0, "plr.criterio_assiduidade": "ASSI. PONT.",
  "plr.assid_min": 9.0, "plr.limite_ok": 70.0, "plr.bonus_proporcional": true, "plr.mes_pagto_s1": 10, "plr.mes_pagto_s2": 3,
  "inss.13": [[1621.0, 7.5], [2902.84, 9.0], [4354.27, 12.0], [8475.55, 14.0]],
};
export const par = (D, k) => (D.par && D.par[k] !== undefined) ? D.par[k] : PADRAO[k];
const cmp = (a, b) => String(a ?? "").localeCompare(String(b ?? ""), "pt-BR", { sensitivity: "base" });

// ---------- critérios ----------
export const idx = (ano, mes) => ano * 2 + (mes <= 6 ? 0 : 1);
export const idxRotulo = i => `${i % 2 === 0 ? 1 : 2}º semestre de ${Math.floor(i / 2)}`;
export const idxDe = (ano, sem) => ano * 2 + (sem === 1 ? 0 : 1);
export function criteriosVigentes(crit, ano, mes) {
  const i = idx(ano, mes);
  return crit.filter(r => r.inicio_idx <= i && (r.fim_idx == null || i <= r.fim_idx)).sort((a, b) => (a.ordem - b.ordem));
}
export const siglasVigentes = (crit, ano, mes) => criteriosVigentes(crit, ano, mes).map(c => c.sigla);

// ---------- avaliação ----------
export const mediaMes = notas => { const v = notas.filter(n => n != null); return v.length ? v.reduce((s, n) => s + n, 0) / (v.length * 10) : null; };
export function faixaEmoji(m) { if (m == null) return ""; const p = m * 100; return p >= 90 ? "🟢" : p >= 80 ? "🔵" : p >= 70 ? "🟣" : p >= 60 ? "🟠" : p >= 50 ? "🟡" : "🔴"; }
export const idAval = (ano, mes, fid) => `${ano}-${String(mes).padStart(2, "0")}_${fid}`;
export function funcionariosDoMes(fs, unidade, ano, mes) {   // quem estava na unidade naquele mês
  const ini = `${ano}-${String(mes).padStart(2, "0")}-01`, fim = `${ano}-${String(mes).padStart(2, "0")}-${String(new Date(Date.UTC(ano, mes, 0)).getUTCDate()).padStart(2, "0")}`;
  return fs.filter(f => f.unidade === unidade && (!f.admissao || f.admissao <= fim) && (!f.demissao || f.demissao >= ini)).sort((a, b) => cmp(a.nome, b.nome));
}

// ---------- PLR ----------
export function valorTabela(D, media) {
  if (media == null) return 0;
  let v = 0;
  [...par(D, "plr.tabela")].sort((a, b) => a[0] - b[0]).forEach(([lim, val]) => { if (media * 100 + 1e-9 >= lim) v = val; });
  return v;
}
export function calcularSemestre(D, ano, sem, unidades = null) {
  const meses = sem === 1 ? [1, 2, 3, 4, 5, 6] : [7, 8, 9, 10, 11, 12], notas = {};
  D.avals.filter(a => +a.ano === ano && meses.includes(+a.mes)).forEach(a => {
    const o = notas[a.func_id] ||= { meses: new Set(), crit: {} };
    const ent = Object.entries(a.notas || {}).filter(([, n]) => n != null);
    if (ent.length) o.meses.add(+a.mes);
    ent.forEach(([s, n]) => (o.crit[s] ||= []).push(+n));
  });
  const vig = siglasVigentes(D.crit, ano, sem === 1 ? 1 : 7), assidSigla = par(D, "plr.criterio_assiduidade");
  const pbonus = par(D, "plr.bonus_assiduidade"), pmin = par(D, "plr.assid_min"), pok = par(D, "plr.limite_ok"), prop = par(D, "plr.bonus_proporcional");
  const out = [];
  [...D.fs].sort((a, b) => cmp(a.unidade, b.unidade) || cmp(a.nome, b.nome)).forEach(f => {
    if (unidades?.length && !unidades.includes(f.unidade)) return;
    const d = notas[f.id];
    if (!d && f.demissao) return;
    const crit = {}; Object.entries(d?.crit || {}).forEach(([s, v]) => { if (v.length && vig.includes(s)) crit[s] = v.reduce((a, b) => a + b, 0) / v.length; });
    const ks = Object.keys(crit), media = ks.length ? ks.reduce((a, s) => a + crit[s], 0) / (ks.length * 10) : null;
    const avos = d ? d.meses.size : 0, base = valorTabela(D, media), proporcional = base * avos / 6, assid = assidSigla ? crit[assidSigla] : undefined;
    const bonus = (assid != null && assid + 1e-9 >= pmin && avos) ? pbonus * (prop ? avos / 6 : 1) : 0;
    const l = { id: f.id, Colaborador: f.nome, Unidade: f.unidade || "", "Meses avaliados": avos };
    vig.forEach(s => { l[s] = s in crit ? r2(crit[s]) : null; });
    Object.assign(l, { "Média": media == null ? null : r2(media * 100), PLR: media == null ? "" : (media * 100 + 1e-9 >= pok ? "OK" : "Ñ"), "Valor da faixa": base,
      "Proporcional (meses/6)": r2(proporcional), "Bônus assiduidade": r2(bonus), "TOTAL R$": r2(r2(proporcional) + r2(bonus)), _empresa: f.empresa });
    out.push(l);
  });
  return out;
}
export function pagamentoDoMes(D, ano, mes) {   // {func_id: valor} do PLR que entra na folha desta competência
  const out = {};
  [[1, ano, par(D, "plr.mes_pagto_s1")], [2, ano - 1, par(D, "plr.mes_pagto_s2")]].forEach(([sem, a, mp]) => {
    if (mes === mp) calcularSemestre(D, a, sem).forEach(l => { if (l["TOTAL R$"]) out[l.id] = (out[l.id] || 0) + l["TOTAL R$"]; });
  });
  return out;
}
export const mesesPagtoPlr = D => [par(D, "plr.mes_pagto_s1"), par(D, "plr.mes_pagto_s2")];

// ---------- 13º salário ----------
function faixas(base, fx) {
  let tot = 0, ant = 0;
  for (const [lim, al] of fx) { if (base > lim) { tot += (lim - ant) * al; ant = lim; } else return tot + (base - ant) * al; }
  return tot;
}
export function inss13(D, base) { const t = par(D, "inss.13").map(([l, a]) => [l, a / 100]); return r2(Math.min(faixas(Math.max(base, 0), t), faixas(1e12, t))); }
export const TIPOS_13 = ["1ª PARC 13º", "2ª PARC 13º"], PARC = { 1: "1ª PARC 13º", 2: "2ª PARC 13º" };
const brData = s => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : "";
export function decimo(D, ano) {
  const ant = {};
  D.antecs.filter(a => TIPOS_13.includes(a.tipo) && String(a.data).slice(0, 4) === String(ano)).forEach(a => { const o = ant[a.func_id] ||= { v: 0, d: "" }; o.v += +a.valor || 0; if (a.data > o.d) o.d = a.data; });
  const out = [];
  [...D.fs].filter(f => !f.demissao && f.admissao).sort((a, b) => cmp(a.empresa || "SEM REGISTRO", b.empresa || "SEM REGISTRO") || cmp(a.nome, b.nome)).forEach(f => {
    const ay = +f.admissao.slice(0, 4), am = +f.admissao.slice(5, 7);
    if (ay > ano) return;
    const avos = ay < ano ? 12 : Math.max(0, Math.min(12, 13 - am));
    if (!avos) return;
    const sal = +f.salario || 0, v13 = sal / 12 * avos, p1 = v13 / 2, inss = inss13(D, v13), p2 = v13 - p1 - inss, pago = ant[f.id]?.v || 0;
    out.push({ id: f.id, NOME: f.nome, "ADMISSÃO": brData(f.admissao), "SALÁRIO": sal, AVOS: avos, "VALOR 13º": r2(v13), "1ª PARCELA": r2(p1), "2ª PARCELA (C/ INSS)": r2(p2),
      "TOTAL BRUTO": r2(p1 + p2), "ANTECIPADO 13º": r2(pago), "VALOR LÍQUIDO": r2(p1 + p2 - pago), "DATA ANTECIPAÇÃO": ant[f.id] ? brData(ant[f.id].d) : "", EMPRESA: f.empresa || "SEM REGISTRO" });
  });
  return out;
}
export function fechadoLinhas(D, ano, parcela) {
  const ant = {}; D.antecs.filter(a => a.tipo === PARC[parcela] && String(a.data).slice(0, 4) === String(ano)).forEach(a => { const o = ant[a.func_id] ||= { v: 0, d: "" }; o.v += +a.valor || 0; if (a.data > o.d) o.d = a.data; });
  const val = {}; D.fechado.filter(x => +x.ano === ano && +x.parcela === parcela).forEach(x => { val[x.func_id] = +x.valor; });
  const out = [];
  [...D.fs].sort((a, b) => cmp(a.empresa || "SEM REGISTRO", b.empresa || "SEM REGISTRO") || cmp(a.nome, b.nome)).forEach(f => {
    if (f.demissao && !(f.id in val) && !(f.id in ant)) return;
    const a = ant[f.id];
    out.push({ id: f.id, NOME: f.nome, "SALÁRIO": +f.salario || 0, EMPRESA: f.empresa || "SEM REGISTRO", VALOR: val[f.id] ?? null, ANTECIPADO: r2(a?.v || 0), "DATA ANTECIPAÇÃO": a ? brData(a.d) : "" });
  });
  return out;
}
