// Cálculos da folha, adiantamento, pagamento de salário e recibos. Só contas (sem tela e sem Firebase),
// portadas do sistema antigo (folha.py, pagto.py, antec.py, avulsos.py, recibo_pag.py).
// D = { fs, faltas, he, vt, vr, ferias, afast, convenio, coop, adiant, excecoes, antecs, parcelas, avulsos, reemb, salarios, plr, par }
import * as R from "./regras.js";

export const TIPOS_HE = ["1 - ADICIONAL NOTURNO", "2 - HORA EXTRA NOTURNA", "3 - HORA EXTRA 50%", "4 - HORA EXTRA 100%"];
export const COLUNAS = ["NOME COMPLETO", "CARGO", "TURNO", "SALÁRIO", "AD NOT", "HE NOT", "H.E 50%", "H.E 100%", "PLR",
  "C. B.", "DESC VT", "VT", "VR", "DESC ALIM.", "FALTAS", "DSR", "MÉDICA", "DESC COOP.", "ADIANT", "FÉRIAS"];
export const COLUNAS_DINHEIRO = ["SALÁRIO", "PLR", "VT", "VR", "DESC ALIM.", "MÉDICA", "DESC COOP.", "ADIANT"];

const PADRAO = { "folha.desc_alim_pct": 1.5, "folha.desc_alim_teto": 77.30, "folha.limite_cb": "08:47", "folha.adiant_pct": 30.0,
  "folha.faltas_periodo": "mes_civil", "ajuda.valor_km": 0.72, "vr.valor_dia": 35.04 };
export const par = (D, k) => (D.par && D.par[k] !== undefined) ? D.par[k] : PADRAO[k];

// arredondamento "comercial" (metade para cima), como o ROUND do banco
export const r2 = n => { const x = +n || 0; return Math.sign(x) * Math.round(Math.abs(x) * 100 + 1e-7) / 100; };
const soma = (arr, f) => arr.reduce((s, x) => s + (+f(x) || 0), 0);
const ymNum = (a, m) => a * 12 + m;

// ---------- apoio ----------
export const compMais = (c, n) => { const t = +c.slice(0, 4) * 12 + (+c.slice(5, 7) - 1) + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, "0")}`; };
const mesCivil = (ano, mes) => [R.comp(ano, mes) + "-01", `${R.comp(ano, mes)}-${String(R.ultimoDiaMes(ano, mes)).padStart(2, "0")}`];
const feriasConf = D => D.ferias.filter(r => r.confirmada === 1 || r.confirmada === true);
const feriasNoMes = (D, ano, mes) => {   // {func_id: [primeiro dia, último dia]}
  const [ini, fim] = mesCivil(ano, mes), out = {};
  D.ferias.filter(r => r.saida <= fim && r.retorno >= ini).forEach(r => {
    const o = out[r.func_id]; out[r.func_id] = o ? [o[0] < r.saida ? o[0] : r.saida, o[1] > r.retorno ? o[1] : r.retorno] : [r.saida, r.retorno];
  });
  return out;
};
export const semVtNaComp = (D, ano, mes) => R.semVtNaComp(ano, mes, feriasConf(D));
// Desconto de alimentação: férias confirmadas contam só no mês em que ficam mais dias (empate: o primeiro)
export function semDescAlim(D, ano, mes) {
  const saida = new Set();
  feriasConf(D).forEach(r => {
    const meses = []; let y = +r.saida.slice(0, 4), m = +r.saida.slice(5, 7); const fy = +r.retorno.slice(0, 4), fm = +r.retorno.slice(5, 7);
    while (ymNum(y, m) <= ymNum(fy, fm)) { meses.push([y, m]); [y, m] = m === 12 ? [y + 1, 1] : [y, m + 1]; }
    let melhor = 0, md = -1;
    meses.forEach(([a, b], k) => { const d = R.diasNoMes(r.saida, r.retorno, a, b); if (d > md) { md = d; melhor = k; } });
    if (meses[melhor][0] === ano && meses[melhor][1] === mes) saida.add(String(r.func_id));
  });
  return saida;
}

// afastamentos
const ultAf = a => a.retorno ? R.addDias(a.retorno, -1) : "9999-12-31";
const afastNoPeriodo = (D, fid, ini, fim) => D.afast.filter(a => String(a.func_id) === String(fid) && a.inicio <= fim && ultAf(a) >= ini);
const afastadoEm = (D, fid, dia) => afastNoPeriodo(D, fid, dia, dia).length > 0;
const soMaternidade = (D, fid, dia) => { const l = afastNoPeriodo(D, fid, dia, dia); return l.length > 0 && l.every(x => x.tipo === "Licença-maternidade"); };
const afastadoMesTodo = (D, fid, ano, mes) => { const [ini, fim] = mesCivil(ano, mes); return afastNoPeriodo(D, fid, ini, fim).some(a => a.inicio <= ini && ultAf(a) >= fim); };

// ---------- VT ----------
export const valorVT = v => r2(((+v.dias_uteis || 0) + (+v.acrescimo || 0) - (+v.desconto || 0)) * (+v.custo_diario || 0));
export const valorVR = v => r2((+v.dias || 0) * (+v.valor_dia || 0));

// ---------- folha ----------
export function calcularFolha(D, ano, mes, empresa) {
  const c = R.comp(ano, mes), [hi, hf] = R.janela(ano, mes), [fi, ff] = mesCivil(ano, mes);
  const [pi, pf] = par(D, "folha.faltas_periodo") === "janela" ? [hi, hf] : [fi, ff];
  const falt = {}, dsr = {}, he = {};
  D.faltas.filter(x => x.data >= pi && x.data <= pf).forEach(x => { falt[x.func_id] = (falt[x.func_id] || 0) + (+x.minutos || 0); if (+x.dsr === 1) dsr[x.func_id] = (dsr[x.func_id] || 0) + 1; });
  D.he.filter(x => x.data >= hi && x.data <= hf).forEach(x => { const k = x.func_id + "|" + x.tipo; he[k] = (he[k] || 0) + (+x.minutos || 0); });
  const vt = {}, vr = {}, med = {}, coop = {};
  D.vt.filter(v => v.competencia === c).forEach(v => { vt[v.func_id] = valorVT(v); });
  D.vr.filter(v => v.competencia === c).forEach(v => { vr[v.func_id] = valorVR(v); });
  D.convenio.filter(v => (v.desconto_a_partir ?? (v.inicio ? String(v.inicio).slice(0, 7) : null) ?? "") <= c).forEach(v => { med[v.func_id] = (med[v.func_id] || 0) + (+v.valor_func || 0); });
  D.coop.filter(v => v.data >= fi && v.data <= ff).forEach(v => { coop[v.func_id] = (coop[v.func_id] || 0) + (+v.valor || 0); });
  const limiteCb = R.parseHHMM(par(D, "folha.limite_cb")) || 527;
  const ferias = feriasNoMes(D, ano, mes), semVt = semVtNaComp(D, ano, mes), semAlim = semDescAlim(D, ano, mes);
  semVt.forEach(i => delete vt[i]);
  const plr = {}; (D.plr || []).filter(x => x.competencia === c).forEach(x => { plr[x.func_id] = (plr[x.func_id] || 0) + (+x.valor || 0); });
  const adi = {}; D.adiant.filter(a => a.competencia === c).forEach(a => { adi[a.func_id] = +a.valor; });
  const pctAlim = par(D, "folha.desc_alim_pct"), teto = par(D, "folha.desc_alim_teto");
  return D.fs.filter(f => f.empresa === empresa && !f.demissao).sort((a, b) => cmp(a.nome, b.nome)).map(f => {
    const i = f.id, sal = +f.salario || 0, fm = falt[i] || 0, h4 = TIPOS_HE.map(t => he[i + "|" + t]);
    const ft = ferias[i];
    return { _id: i, "NOME COMPLETO": f.nome, "CARGO": f.cargo, "TURNO": f.turno, "SALÁRIO": sal,
      "AD NOT": h4[0] ? R.minHHMM(h4[0]) : "", "HE NOT": h4[1] ? R.minHHMM(h4[1]) : "", "H.E 50%": h4[2] ? R.minHHMM(h4[2]) : "", "H.E 100%": h4[3] ? R.minHHMM(h4[3]) : "",
      "PLR": plr[i] ?? null, "C. B.": fm > limiteCb ? "0 - NÃO" : "1 - SIM",
      "DESC VT": (vt[i] || 0) > 0 ? "DESC 6%" : "", "VT": vt[i] ?? null,
      "DESC ALIM.": semAlim.has(i) ? 0 : Math.min(sal * (pctAlim / 100), teto), "FALTAS": R.minHHMM(fm), "DSR": dsr[i] ? `${dsr[i]} DSR` : "",
      "MÉDICA": r2(med[i] || 0), "DESC COOP.": r2(coop[i] || 0), "ADIANT": adi[i] ?? null, "VR": vr[i] ?? null,
      "FÉRIAS": ft ? `${R.brCurta(ft[0])} a ${R.brCurta(ft[1])}` : "" };
  });
}
const cmp = (a, b) => String(a ?? "").localeCompare(String(b ?? ""), "pt-BR", { sensitivity: "base" });

export function avisoVR(linhas) {
  const sem = linhas.filter(l => (l.VR == null) && !l["FÉRIAS"]).map(l => l["NOME COMPLETO"]);
  return sem.length ? "OBS 4: sem VR lançado nesta competência (conferir):\n" + sem.map(n => "• " + n).join("\n") : null;
}
const TURNO_RE = /DAS\s+(\d{1,2})h(\d{2})?\s+[ÀA]S\s+(\d{1,2})h(\d{2})?/i;
export function periodoNoturno(turno) {
  const r = TURNO_RE.exec(turno || ""); if (!r) return [];
  const ini = +r[1] * 60 + +(r[2] || 0); let fim = +r[3] * 60 + +(r[4] || 0); if (fim <= ini) fim += 1440;
  return [[0, 300], [1320, 1740]].map(([a, b]) => [Math.max(ini, a), Math.min(fim, b)]).filter(([a, b]) => b > a);
}
const hm = m => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}h${String(m % 60).padStart(2, "0")}`;
export function avisoNoturno(linhas) {
  const g = new Map();
  linhas.forEach(l => { if (periodoNoturno(l.TURNO).length) g.set(l.TURNO, [...(g.get(l.TURNO) || []), l["NOME COMPLETO"]]); });
  if (!g.size) return null;
  const out = ["OBS 1: funcionários com horário noturno (entre 22h e 05h). Lançar o adicional noturno para:"];
  g.forEach((nomes, turno) => { const tr = periodoNoturno(turno), mins = soma(tr, ([a, b]) => b - a);
    out.push(`• ${nomes.join(", ")} — turno ${turno}: ${tr.map(([a, b]) => `${hm(a)} às ${hm(b)}`).join(" e ")} (${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, "0")} por dia)`); });
  return out.join("\n");
}
export function informativos(D, empresa, ano, mes) {
  const linhas = [], [ini, fim] = mesCivil(ano, mes);
  D.fs.filter(f => !f.demissao && (!empresa || f.empresa === empresa)).sort((a, b) => cmp(a.nome, b.nome)).forEach(f => {
    const p = []; if (f.sem_adiant) p.push("não recebe adiantamento"); if (f.sem_vt) p.push("não recebe VT (sem desconto de 6%)"); if (f.info) p.push(f.info);
    if (p.length) linhas.push(`• ${f.nome}: ${p.join("; ")}`);
  });
  const afs = [];
  D.fs.filter(f => (!empresa || f.empresa === empresa) && !f.demissao).sort((a, b) => cmp(a.nome, b.nome)).forEach(f => afastNoPeriodo(D, f.id, ini, fim).forEach(a => afs.push(`• ${f.nome}: ${R.textoAfast(a)}`)));
  const out = [];
  if (linhas.length) out.push("OBS 2: informações sobre funcionários (conferir antes de enviar à contabilidade):", ...linhas);
  if (afs.length) out.push("OBS 3: afastados na competência:", ...afs);
  return out.join("\n") || null;
}

// ---------- adiantamento ----------
export function motivoSemAdiantamento(D, f, dataPag) {
  if (f.sem_adiant) return "marcado como 'não recebe adiantamento'";
  if (f.admissao && R.diffDias(dataPag, f.admissao) < 15) return "menos de 15 dias de registro";
  if (afastadoEm(D, f.id, dataPag) && !soMaternidade(D, f.id, dataPag)) return "afastado(a)";
  if (D.ferias.some(r => String(r.func_id) === String(f.id) && r.saida <= dataPag && r.retorno >= dataPag)) return "de férias na data de pagamento";
  return null;
}
export const valorAdiant = (salario, pct) => Math.ceil(Math.round((+salario || 0) * pct * 1e6) / 1e6 - 1e-9);
const ativosCom = D => D.fs.filter(f => !f.demissao && String(f.empresa || "") !== "");
export function gerarAdiantamento(D, ano, mes, dataPag) {
  const c = R.comp(ano, mes), exc = D.excecoes || {}, padrao = par(D, "folha.adiant_pct") / 100, fora = [], linhas = [];
  ativosCom(D).sort((a, b) => cmp(a.empresa, b.empresa) || cmp(a.nome, b.nome)).forEach(f => {
    const m = motivoSemAdiantamento(D, f, dataPag);
    if (m) { fora.push([f.nome, m]); return; }
    const pct = exc[f.id] ?? padrao;
    linhas.push({ competencia: c, func_id: f.id, pct, valor: valorAdiant(f.salario, pct) });
  });
  return { linhas, fora };
}

// ---------- antecipações ----------
export const DESTINOS = { adiant: "Adiantamento", salario: "Pagamento de salário" };
export function descontosMes(D, competencia, destino) {
  const por = {}; D.antecs.forEach(a => { por[a.id] = a; });
  const out = {};
  D.parcelas.filter(p => p.competencia === competencia && p.destino === destino && por[p.antec_id]).forEach(p => { const fid = por[p.antec_id].func_id; out[fid] = (out[fid] || 0) + (+p.valor || 0); });
  Object.keys(out).forEach(k => { out[k] = r2(out[k]); });
  return out;
}
export function sugerirParcelas(valor, n, compInicial) {
  const base = r2(valor / n), out = [];
  for (let i = 0; i < n; i++) out.push([i % 2 === 0 ? "adiant" : "salario", compMais(compInicial, Math.floor(i / 2)), i < n - 1 ? base : r2(valor - base * (n - 1))]);
  return out;
}

// ---------- avulsos ----------
export const avulsosDoMes = (D, c) => D.avulsos.filter(a => (!+a.recorrente && a.competencia_ini === c) || (+a.recorrente && a.competencia_ini <= c && (!a.competencia_fim || a.competencia_fim >= c)));
export function totaisAvulsos(D, c) {
  const out = {}; avulsosDoMes(D, c).forEach(a => { const d = out[a.func_id] ||= { ganho: 0, desconto: 0 }; d[a.tipo] = r2(d[a.tipo] + (+a.valor || 0)); }); return out;
}
export function itensAvulsos(D, c) {
  const out = {}; avulsosDoMes(D, c).sort((a, b) => cmp(a.tipo, b.tipo) * -1 || cmp(a.descricao, b.descricao)).forEach(a => { (out[a.func_id] ||= { ganho: [], desconto: [] })[a.tipo].push([a.descricao, +a.valor]); }); return out;
}
export function encerrarAvulso(a, competencia) {   // fixo: encerra no mês anterior; do mês: apaga
  return (+a.recorrente && a.competencia_ini < competencia) ? { acao: "encerrar", fim: compMais(competencia, -1) } : { acao: "apagar" };
}

// ---------- ajuda de custo por fora: bonificação fixa, KM, reembolsos ----------
export const diasUteisVT = (D, ano, mes) => { const l = D.vt.filter(v => v.competencia === R.comp(ano, mes)); const m = Math.max(0, ...l.map(v => +v.dias_uteis || 0)); return m || null; };
export function extrasMes(D, ano, mes) {
  const dias = diasUteisVT(D, ano, mes), out = {}, vkmPadrao = +par(D, "ajuda.valor_km"), c = R.comp(ano, mes);
  D.fs.filter(f => !f.demissao && ((+f.bonif_fixa || 0) > 0 || (+f.km_dia || 0) > 0)).forEach(f => {
    const vkm = +f.valor_km || vkmPadrao;
    out[f.id] = { fixo: r2(f.bonif_fixa || 0), km: dias ? r2((+f.km_dia || 0) * vkm * dias) : 0, reemb: 0, dias, km_dia: +f.km_dia || 0, valor_km: vkm };
  });
  const rb = {}; D.reemb.filter(r => r.competencia === c).forEach(r => { rb[r.func_id] = (rb[r.func_id] || 0) + (+r.valor || 0); });
  Object.entries(rb).forEach(([fid, v]) => { const d = out[fid] ||= { fixo: 0, km: 0, reemb: 0, dias, km_dia: 0, valor_km: vkmPadrao }; d.reemb = r2(v); });
  Object.values(out).forEach(d => { d.total = r2(d.fixo + d.km + d.reemb); });
  return out;
}
export const idSal = (c, fid) => `${c}_${fid}`;

// Cria as linhas de quem ainda não está na lista do pagamento. Devolve {novas, fora}.
export function gerarListaSalario(D, ano, mes, empresa) {
  const c = R.comp(ano, mes), ex = extrasMes(D, ano, mes), dAnt = descontosMes(D, c, "salario"), av = totaisAvulsos(D, c);
  const ja = new Set(D.salarios.filter(s => s.competencia === c).map(s => s.func_id)), novas = [], fora = [];
  ativosCom(D).filter(f => !empresa || f.empresa === empresa).sort((a, b) => cmp(a.empresa, b.empresa) || cmp(a.nome, b.nome)).forEach(f => {
    if (afastadoMesTodo(D, f.id, ano, mes)) { fora.push([f.nome, "afastado(a) o mês todo"]); return; }
    if (ja.has(f.id)) return;
    const e = ex[f.id]?.total || 0, d = dAnt[f.id] || 0, g = av[f.id]?.ganho || 0, dv = av[f.id]?.desconto || 0;
    novas.push({ competencia: c, func_id: f.id, unidade: f.unidade || "", ajuda_custo: r2(e + g), descontos: r2(d + dv), valor_total: r2(e + g - d - dv), extra_aplicado: e, desc_antec: d, avulso_g: g, avulso_d: dv });
  });
  return { novas, fora };
}
// Os três "sincronizar" devolvem as alterações (só a diferença), sem mexer no que foi digitado.
export function sincronizarExtras(D, ano, mes, fid = null) {
  const ex = extrasMes(D, ano, mes), c = R.comp(ano, mes), up = [];
  D.salarios.filter(r => r.competencia === c && (!fid || r.func_id === fid)).forEach(r => {
    const novo = ex[r.func_id]?.total || 0, delta = r2(novo - (r.extra_aplicado || 0));
    if (Math.abs(delta) < 0.005) return;
    up.push({ id: r.id, dados: { ajuda_custo: r2(Math.max(0, r.ajuda_custo + delta)), valor_total: r2(r.valor_total + delta), extra_aplicado: novo } });
  });
  return up;
}
export function sincronizarAntec(D, ano, mes) {
  const c = R.comp(ano, mes), novoD = descontosMes(D, c, "salario"), up = [];
  D.salarios.filter(r => r.competencia === c).forEach(r => {
    const novo = novoD[r.func_id] || 0, delta = r2(novo - (r.desc_antec || 0));
    if (Math.abs(delta) < 0.005) return;
    up.push({ id: r.id, dados: { descontos: r2(Math.max(0, (r.descontos || 0) + delta)), valor_total: r2((r.valor_total || 0) - delta), desc_antec: novo } });
  });
  return up;
}
export function sincronizarAvulsos(D, ano, mes) {
  const c = R.comp(ano, mes), novo = totaisAvulsos(D, c), up = [];
  D.salarios.filter(r => r.competencia === c).forEach(r => {
    const g = novo[r.func_id]?.ganho || 0, d = novo[r.func_id]?.desconto || 0, dg = r2(g - (r.avulso_g || 0)), dd = r2(d - (r.avulso_d || 0));
    if (Math.abs(dg) < 0.005 && Math.abs(dd) < 0.005) return;
    up.push({ id: r.id, dados: { ajuda_custo: r2(Math.max(0, r.ajuda_custo + dg)), descontos: r2(Math.max(0, r.descontos + dd)), valor_total: r2(r.valor_total + dg - dd), avulso_g: g, avulso_d: d } });
  });
  return up;
}

// ---------- recibos ----------
const UN = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const DEZ = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CEN = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
function ate999(n) {
  if (n === 100) return "cem";
  const c = Math.floor(n / 100), r = n % 100, p = [];
  if (c) p.push(CEN[c]);
  if (r) p.push(r < 20 ? UN[r] : DEZ[Math.floor(r / 10)] + (r % 10 ? ` e ${UN[r % 10]}` : ""));
  return p.join(" e ");
}
function inteiro(n) {
  if (n === 0) return "zero";
  const p = []; const mi = Math.floor(n / 1e6); n %= 1e6;
  if (mi) p.push(`${ate999(mi)} ${mi === 1 ? "milhão" : "milhões"}`);
  const mil = Math.floor(n / 1000); n %= 1000;
  if (mil) p.push(`${ate999(mil)} mil`);
  if (n) p.push(ate999(n));
  return p.join(", ");
}
export function extenso(valor) {
  const v = Math.round(((+valor || 0) + 1e-9) * 100) / 100, reais = Math.floor(v + 1e-9), cent = Math.round((v - reais) * 100), out = [];
  if (reais) out.push(`${inteiro(reais)} ${reais === 1 ? "real" : "reais"}`);
  if (cent) out.push(`${inteiro(cent)} ${cent === 1 ? "centavo" : "centavos"}`);
  return out.length ? out.join(" e ") : "zero real";
}
export function dadosRecibos(D, ano, mes, empresa) {
  const c = R.comp(ano, mes), vt = {}; D.vt.filter(v => v.competencia === c).forEach(v => { vt[v.func_id] = valorVT(v); });
  semVtNaComp(D, ano, mes).forEach(i => delete vt[i]);
  const ex = extrasMes(D, ano, mes), av = itensAvulsos(D, c), adi = {}; D.adiant.filter(a => a.competencia === c).forEach(a => { adi[a.func_id] = +a.valor; });
  const ant = descontosMes(D, c, "salario");
  return D.fs.filter(f => !f.demissao && f.empresa === empresa).sort((a, b) => cmp(a.nome, b.nome)).map(f => {
    const i = f.id, prov = [["Serviços Prestados", +f.salario || 0]];
    if (vt[i]) prov.push(["Vale Transporte", vt[i]]);
    const e = ex[i] || {};
    if (e.fixo) prov.push(["Bonificação", e.fixo]); if (e.km) prov.push(["KM", e.km]); if (e.reemb) prov.push(["Reembolsos", e.reemb]);
    prov.push(...(av[i]?.ganho || []));
    const desc = [];
    if (adi[i]) desc.push(["Adiantamento:", adi[i]]); if (ant[i]) desc.push(["Antecipação:", ant[i]]);
    desc.push(...(av[i]?.desconto || []).map(([d, v]) => [d + ":", v]));
    const tp = r2(soma(prov, x => x[1])), td = r2(soma(desc, x => x[1]));
    return { nome: f.nome, prov, desc, total_prov: tp, total_desc: td, liquido: r2(tp - td) };
  });
}
