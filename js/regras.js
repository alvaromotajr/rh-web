// Regras de negócio (puras, sem tela): competência, feriados, dias úteis, VT, conferências de lançamento.
// Datas sempre como texto "AAAA-MM-DD".
const p2 = n => String(n).padStart(2, "0");
export const dtUTC = s => new Date(s + "T00:00:00Z");
export const isoDe = d => d.toISOString().slice(0, 10);
export const addDias = (s, n) => isoDe(new Date(dtUTC(s).getTime() + n * 864e5));
export const diffDias = (a, b) => Math.round((dtUTC(a) - dtUTC(b)) / 864e5);            // a - b
export const diaSem = s => (dtUTC(s).getUTCDay() + 6) % 7;                              // 0 = segunda ... 6 = domingo
export const NOMES_DIA = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
export const brData = s => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : "";
export const brCurta = s => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
export const ultimoDiaMes = (ano, mes) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();

// ---- competência ----
export const comp = (ano, mes) => `${ano}-${p2(mes)}`;
export function janela(ano, mes) {   // horas extras e faltas: dia 21 do mês anterior até dia 20
  const ini = mes === 1 ? `${ano - 1}-12-21` : `${ano}-${p2(mes - 1)}-21`;
  return [ini, `${ano}-${p2(mes)}-20`];
}
export function compDaData(s) {      // competência (AAAA-MM) a que a data pertence
  let a = +s.slice(0, 4), m = +s.slice(5, 7); const d = +s.slice(8, 10);
  if (d >= 21) { if (m === 12) { a++; m = 1; } else m++; }
  return comp(a, m);
}
export const compBr = c => `${c.slice(5, 7)}/${c.slice(0, 4)}`;

// ---- horas ----
export function parseHHMM(t) {
  const m = /^(\d{1,3}):(\d{2})$/.exec(String(t || "").trim());
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  return mi < 60 ? h * 60 + mi : null;
}
export const minHHMM = m => { m = Math.round(+m || 0); return `${p2(Math.floor(m / 60))}:${p2(m % 60)}`; };
export function calcMinutos(ent, sai, descanso) {   // passa da meia-noite se a saída for menor; desconta 1h de descanso
  if (ent === sai) return 0;
  let m = sai - ent; if (m < 0) m += 1440;
  return m - (descanso ? 60 : 0);
}
export function maskHora(el) {                      // digitando 0630 vira 06:30
  const d = el.value.replace(/\D/g, "").slice(0, 4);
  el.value = d.length > 2 ? d.slice(0, 2) + ":" + d.slice(2) : d;
}

// ---- feriados ----
function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const x = h + l - 7 * m + 114;
  return `${ano}-${p2(Math.floor(x / 31))}-${p2((x % 31) + 1)}`;
}
export function nacionais(ano) {   // Map iso -> nome
  const fixos = [[1, 1, "Confraternização Universal"], [4, 21, "Tiradentes"], [5, 1, "Dia do Trabalho"], [9, 7, "Independência do Brasil"],
    [10, 12, "Nossa Senhora Aparecida"], [11, 2, "Finados"], [11, 15, "Proclamação da República"], [12, 25, "Natal"]];
  if (ano >= 2024) fixos.push([11, 20, "Dia da Consciência Negra"]);
  const m = new Map(fixos.map(([mm, dd, n]) => [`${ano}-${p2(mm)}-${p2(dd)}`, n]));
  m.set(addDias(pascoa(ano), -2), "Sexta-feira Santa");
  return m;
}
export function feriadosEntre(ini, fim, extras = []) {   // Map iso -> nome (nacionais + extras cadastrados)
  const todos = new Map();
  for (let a = +ini.slice(0, 4); a <= +fim.slice(0, 4); a++) nacionais(a).forEach((n, d) => todos.set(d, n));
  extras.forEach(e => todos.set(e.data, e.nome));
  return todos;
}
export function diasUteis(ini, fim, extras = []) {   // segunda a sexta, sem feriados -> {n, descontados:[[data,nome]]}
  const fer = feriadosEntre(ini, fim, extras);
  let n = 0; const descontados = [];
  for (let d = ini; d <= fim; d = addDias(d, 1)) {
    if (diaSem(d) >= 5) continue;
    if (fer.has(d)) descontados.push([d, fer.get(d)]); else n++;
  }
  return { n, descontados };
}

// ---- férias e VT ----
export function diasNoMes(saida, retorno, ano, mes) {   // dias das férias (saída a retorno, inclusive) dentro do mês
  const ini = `${ano}-${p2(mes)}-01`, fim = `${ano}-${p2(mes)}-${p2(ultimoDiaMes(ano, mes))}`;
  const a = saida > ini ? saida : ini, b = retorno < fim ? retorno : fim;
  return Math.max(diffDias(b, a) + 1, 0);
}
// O VT paga o mês seguinte: sem VT na competência quem tem férias CONFIRMADAS em mais da metade do mês seguinte.
export function semVtNaComp(ano, mes, feriasConf) {
  const [a, m] = mes === 12 ? [ano + 1, 1] : [ano, mes + 1];
  const total = ultimoDiaMes(a, m), por = new Map();
  feriasConf.forEach(r => por.set(String(r.func_id), (por.get(String(r.func_id)) || 0) + diasNoMes(r.saida, r.retorno, a, m)));
  return new Set([...por].filter(([, d]) => d * 2 > total).map(([i]) => i));
}
const maisAnos = (s, n) => { const d = dtUTC(s); const r = new Date(Date.UTC(d.getUTCFullYear() + n, d.getUTCMonth(), d.getUTCDate())); return (r.getUTCMonth() !== d.getUTCMonth()) ? `${d.getUTCFullYear() + n}-03-01` : isoDe(r); };
export function direitoEm(adm, periodo) {   // data a partir da qual o período 'AAAA/AAAA' dá direito a férias
  const k = parseInt(String(periodo).slice(0, 4), 10) - +adm.slice(0, 4);
  return isNaN(k) || k < 0 ? null : maisAnos(adm, k + 1);
}
export function periodoSugerido(adm, feriasDaPessoa, ignorarId = null) {   // 1º período que ainda não tem 30 dias lançados
  const usados = {};
  feriasDaPessoa.filter(r => r.id !== ignorarId).forEach(r => { const p = String(r.periodo || "").trim(); usados[p] = (usados[p] || 0) + (+r.dias || 0); });
  for (let k = 0; k <= 60; k++) { const rot = `${+adm.slice(0, 4) + k}/${+adm.slice(0, 4) + k + 1}`; if ((usados[rot] || 0) < 30) return rot; }
  return "";
}

// ---- conferências ao lançar (devolvem lista de avisos; vazia = tudo certo) ----
// d = { p:{nome,admissao,demissao}, faltas, extras, ferias, atestados, afast }
const ultimoAfast = a => a.retorno ? addDias(a.retorno, -1) : "9999-12-31";
export const textoAfast = a => a.retorno ? `${a.tipo} de ${brData(a.inicio)} a ${brData(ultimoAfast(a))}`
  : `${a.tipo} desde ${brData(a.inicio)}${a.retorno_previsto ? `, retorno previsto ${brData(a.retorno_previsto)}` : ""}`;
const vida = (p, ini, fim) => {
  const o = [];
  if (p.admissao && ini < p.admissao) o.push(`${p.nome} foi admitido(a) em ${brData(p.admissao)}; a data é anterior à admissão.`);
  if (p.demissao && fim > p.demissao) o.push(`${p.nome} foi desligado(a) em ${brData(p.demissao)}; a data é posterior ao desligamento.`);
  return o;
};
const afast = (d, ini, fim) => (d.afast || []).filter(a => a.inicio <= fim && ultimoAfast(a) >= ini)
  .map(a => `${d.p.nome} está afastado(a): ${textoAfast(a)}. Não deveria haver lançamento neste período.`);
const entre = (lista, ini, fim) => lista.filter(x => x.data >= ini && x.data <= fim);
const feriasEm = (d, ini, fim, ignorar) => (d.ferias || []).filter(f => f.saida <= fim && f.retorno >= ini && f.id !== ignorar);
const atestEm = (d, ini, fim) => (d.atestados || []).filter(a => {
  const pri = a.data, ult = a.retorno ? addDias(a.retorno, -1) : a.data; return pri <= fim && ult >= ini;
}).map(a => a.retorno ? `atestado de ${brData(a.data)} a ${brData(addDias(a.retorno, -1))}` : `declaração de horas em ${brData(a.data)}`);
const diasTxt = l => l.map(x => `${brData(x.data)} (${minHHMM(x.minutos)})`).join(", ");

export function paraFalta(d, dia) {
  const n = d.p.nome, av = [...vida(d.p, dia, dia), ...afast(d, dia, dia)];
  const f = entre(d.faltas, dia, dia);
  if (f.length) av.push(`Já existe falta de ${n} em ${brData(dia)} (${minHHMM(f[0].minutos)}).`);
  entre(d.extras, dia, dia).forEach(h => av.push(`${n} tem hora extra em ${brData(dia)} (${h.tipo}, ${minHHMM(h.minutos)}). Falta e hora extra no mesmo dia não fazem sentido.`));
  feriasEm(d, dia, dia).forEach(fe => av.push(`${n} está de férias de ${brData(fe.saida)} a ${brData(fe.retorno)}.`));
  atestEm(d, dia, dia).forEach(a => av.push(`${n} tem ${a} cobrindo esta data.`));
  return av;
}
export function paraHE(d, dia, tipo, ignorarId = null) {
  const n = d.p.nome, av = [...vida(d.p, dia, dia), ...afast(d, dia, dia)];
  entre(d.faltas, dia, dia).forEach(f => av.push(`${n} tem falta em ${brData(dia)} (${minHHMM(f.minutos)}). Hora extra no mesmo dia da falta não faz sentido.`));
  entre(d.extras, dia, dia).filter(h => h.tipo === tipo && h.id !== ignorarId)
    .forEach(h => av.push(`Já existe ${tipo} de ${n} em ${brData(dia)} (${minHHMM(h.minutos)}).`));
  feriasEm(d, dia, dia).forEach(fe => av.push(`${n} está de férias de ${brData(fe.saida)} a ${brData(fe.retorno)}.`));
  atestEm(d, dia, dia).forEach(a => av.push(`${n} tem ${a} cobrindo esta data.`));
  return av;
}
export function paraAtestado(d, tipo, dia, dias) {
  const fim = tipo === "ATESTADO" ? addDias(dia, Math.max(+dias, 1) - 1) : dia, n = d.p.nome;
  const av = [...vida(d.p, dia, fim), ...afast(d, dia, fim)];
  atestEm(d, dia, fim).forEach(o => av.push(`${n} já tem ${o} que coincide com este período.`));
  const f = entre(d.faltas, dia, fim); if (f.length) av.push(`${n} tem falta(s) nesse período: ${diasTxt(f)}.`);
  const h = entre(d.extras, dia, fim); if (h.length) av.push(`${n} tem hora(s) extra(s) nesse período: ${diasTxt(h)}.`);
  feriasEm(d, dia, fim).forEach(fe => av.push(`${n} está de férias de ${brData(fe.saida)} a ${brData(fe.retorno)}.`));
  return av;
}
export function paraFerias(d, saida, dias, periodo = null, ignorarId = null) {
  const fim = addDias(saida, Math.max(+dias, 1) - 1), n = d.p.nome, av = [];
  if (saida < hojeISO()) av.push(`A data de saída (${brData(saida)}) é ANTERIOR a hoje (${brData(hojeISO())}). Confirme que são férias já gozadas.`);
  if (periodo && d.p.admissao) {
    const livre = direitoEm(d.p.admissao, periodo);
    if (livre && saida < livre) av.push(`${n} ainda não tem direito a férias do período aquisitivo ${periodo}: ele só se completa em ${brData(livre)}.`);
    const ja = (d.ferias || []).filter(f => String(f.periodo || "").trim() === periodo.trim() && f.id !== ignorarId).reduce((s, f) => s + (+f.dias || 0), 0);
    if (ja + +dias > 30) av.push(`O período ${periodo} já tem ${ja} dia(s) de férias lançado(s); com estes ${+dias} passa de 30 dias.`);
  }
  av.push(...vida(d.p, saida, fim), ...afast(d, saida, fim));
  feriasEm(d, saida, fim, ignorarId).forEach(fe => av.push(`${n} já tem férias de ${brData(fe.saida)} a ${brData(fe.retorno)} que coincidem com este período.`));
  const f = entre(d.faltas, saida, fim); if (f.length) av.push(`${n} tem falta(s) dentro das férias: ${diasTxt(f)}.`);
  const h = entre(d.extras, saida, fim); if (h.length) av.push(`${n} tem hora(s) extra(s) dentro das férias: ${diasTxt(h)}.`);
  atestEm(d, saida, fim).forEach(a => av.push(`${n} tem ${a} dentro das férias.`));
  return av;
}
