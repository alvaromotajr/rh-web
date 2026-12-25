// Etapa 5 – regras puras (sem tela): rescisão, banco de horas, calculadora de HE, contrato de experiência,
// relatórios (cesta de Natal, day off, Fonseca, Lifecard) e alteração de cargo/salário.
// Datas sempre "AAAA-MM-DD".
import { addDias, diffDias } from "./regras.js";

export const PAD = {
  "inss.rescisao": [[1412.0, 7.5], [2666.68, 9.0], [4000.03, 12.0], [7786.02, 14.0]], "inss.rescisao_teto": 908.85,
  "irrf.rescisao": [[2259.20, 0.0, 0.0], [2826.65, 7.5, 169.44], [3751.05, 15.0, 381.44], [4664.68, 22.5, 662.77]], "irrf.ultima": [27.5, 896.0],
  "he.encargos": 2.1463, "lifecard.valor": 46.0,
};
export const getp = (par, k) => (par && k in par ? par[k] : PAD[k]);
const r2 = x => Number(Number(x).toFixed(2));    // igual ao round() do Python

export const MESES_MAI = ["JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"];
const diasNoMes = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate();
const ymd = s => [+s.slice(0, 4), +s.slice(5, 7), +s.slice(8, 10)];
const iso = (a, m, d) => `${String(a).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

// ---------------- rescisão ----------------
export const MODELOS = ["Demissão SEM Justa Causa", "Demissão COM Justa Causa", "Acordo entre as Partes", "Pedido de Demissão", "Término de Contrato de Experiência"];
export const NOTAS = {
  [MODELOS[0]]: "Sem justa causa: aviso prévio, férias + 1/3, 13º proporcional, multa de 40% do FGTS e saque do FGTS.",
  [MODELOS[1]]: "Com justa causa: só saldo de salário e férias vencidas + 1/3. Sem aviso, férias e 13º proporcionais, multa e saque do FGTS.",
  [MODELOS[2]]: "Acordo (art. 484-A): aviso indenizado pela metade, férias + 1/3 e 13º proporcional, multa de 20% e saque de até 80% do FGTS.",
  [MODELOS[3]]: "Pedido de demissão: saldo, férias + 1/3 e 13º proporcional. Sem multa nem saque do FGTS. Aviso não cumprido (indenizado) é descontado.",
  [MODELOS[4]]: "Término do contrato de experiência: saldo, férias proporcionais + 1/3 e 13º proporcional, com saque do FGTS. Sem aviso e sem multa de 40%.",
};
const MULTA = { [MODELOS[0]]: 0.4, [MODELOS[2]]: 0.2 }, SAQUE = { [MODELOS[0]]: 1.0, [MODELOS[2]]: 0.8, [MODELOS[4]]: 1.0 };

function faixas(base, fx) {
  let tot = 0, ant = 0;
  for (const [lim, al] of fx) { if (base > lim) { tot += (lim - ant) * al; ant = lim; } else return tot + (base - ant) * al; }
  return tot;
}
export function inssRescisao(base, par) {
  const t = getp(par, "inss.rescisao").map(([l, a]) => [l, a / 100]);
  if (base <= 0) return 0;
  return base > t[t.length - 1][0] ? getp(par, "inss.rescisao_teto") : faixas(base, t);
}
export function irrfRescisao(base, par) {
  for (const [lim, al, ded] of getp(par, "irrf.rescisao")) if (base <= lim) return Math.max(base * al / 100 - ded, 0);
  const [al, ded] = getp(par, "irrf.ultima");
  return Math.max(base * al / 100 - ded, 0);
}
export function maisMeses(d, n) {
  const [a0, m0, d0] = ymd(d), t = m0 - 1 + n, a = a0 + Math.floor(t / 12), m = ((t % 12) + 12) % 12 + 1;
  return iso(a, m, Math.min(d0, diasNoMes(a, m)));
}
export function avos13(adm, fim) {
  const [fa, fm, fd] = ymd(fim), [aa, am] = ymd(adm), ano = fa;
  const [ia, im] = aa === ano ? [aa, am] : [ano, 1];
  let avos = (fa - ia) * 12 + fm - im + 1;
  if (fd < 15 && aa !== ano) avos -= 1;
  return Math.max(0, Math.min(12, avos));
}
export function avosFerias(adm, fim) {
  const [fa, fm] = ymd(fim), [aa, am] = ymd(adm);
  let meses = (fa - aa) * 12 + fm - am, ult = maisMeses(adm, meses);
  if (ult > fim) { meses -= 1; ult = maisMeses(adm, meses); }
  let avos = ((meses % 12) + 12) % 12;
  if (diffDias(fim, ult) >= 15) avos += 1;
  return Math.min(avos, 12);
}
export function rescisao(adm, resc, sal, avisoInd, qtdFerias, modelo = MODELOS[0], par = {}) {
  const justa = modelo === MODELOS[1], acordo = modelo === MODELOS[2], pedido = modelo === MODELOS[3];
  const avisoDevido = modelo === MODELOS[0] || modelo === MODELOS[2];
  let anos = ymd(resc)[0] - ymd(adm)[0];
  if (maisMeses(adm, anos * 12) > resc) anos -= 1;
  anos = Math.max(anos, 0);
  const diasProp = Math.min(anos * 3, 60), diasTotal = 30 + diasProp;
  let vAviso = 0, diasInd = 0, descAviso = 0, fimTrab, fimProj;
  if (avisoDevido && avisoInd) {
    fimTrab = resc; fimProj = addDias(resc, diasTotal); vAviso = sal / 30 * diasTotal; diasInd = diasTotal;
    if (acordo) { vAviso /= 2; diasInd = Math.floor(diasTotal / 2); }
  } else if (avisoDevido) {
    fimTrab = addDias(resc, 30); fimProj = addDias(fimTrab, diasProp); vAviso = sal / 30 * diasProp; diasInd = diasProp;
  } else if (pedido && !avisoInd) { fimTrab = fimProj = addDias(resc, 30); }
  else if (pedido) { fimTrab = fimProj = resc; descAviso = sal; }
  else { fimTrab = fimProj = resc; }
  const diasMes = ymd(resc)[2], saldo = sal / 30 * diasMes, ferVenc = sal * qtdFerias;
  const aFer = justa ? 0 : avosFerias(adm, fimTrab), a13 = justa ? 0 : avos13(adm, fimTrab);
  const ferProp = sal / 12 * aFer, v13 = sal / 12 * a13;
  const n = diasInd >= 15 ? Math.floor(diasInd / 30) + (diasInd % 30 >= 15 ? 1 : 0) : 0;
  const v13Av = sal / 12 * n, ferAv = sal / 12 * n;
  const prov = [saldo, ferVenc, ferVenc / 3, ferProp, ferProp / 3, v13, vAviso, v13Av, ferAv, ferAv / 3];
  const inssS = inssRescisao(saldo, par), inss13 = inssRescisao(v13 + v13Av, par);
  const irrfS = irrfRescisao(saldo - inssS, par), irrf13 = irrfRescisao(v13 + v13Av - inss13, par);
  const totalProv = prov.reduce((a, b) => a + b, 0), totalDesc = inssS + inss13 + irrfS + irrf13 + descAviso;
  const [pa, pm, pd] = ymd(fimProj), [aa, am, ad] = ymd(adm);
  let meses = (pa - aa) * 12 + pm - am; if (pd < ad) meses -= 1;
  const fgts = Math.max(meses, 0) * sal * 0.08;
  let linhas = [
    ["Saldo de Salário", `${diasMes} dias`, sal, saldo, null],
    ["Férias Proporcionais", `${aFer} avos`, sal, ferProp, null],
    ["1/3 Férias Proporcionais", "", ferProp, ferProp / 3, null],
    ["Férias Vencidas", `${qtdFerias} período(s)`, sal, ferVenc, null],
    ["1/3 Férias Vencidas", "", ferVenc, ferVenc / 3, null],
    ["Décimo Terceiro Salário", `${a13} avos`, sal, v13, null],
    ["Aviso Prévio Lei nº 12.506" + (acordo && avisoInd ? " (metade - acordo)" : ""), `${diasInd} dias`, sal, vAviso, null],
    ["13º Salário Indenizado (Projeção)", `${n} avos`, sal, v13Av, null],
    ["Férias Indenizadas (Projeção)", `${n} avos`, sal, ferAv, null],
    ["1/3 Férias Indenizadas (Projeção)", "", ferAv, ferAv / 3, null],
    ["INSS Saldo de Salário", "", saldo, null, inssS],
    ["INSS 13º Salário", "", v13 + v13Av, null, inss13],
    ["IRRF Saldo de Salário", "", saldo - inssS, null, irrfS],
    ["IRRF 13º Salário", "", v13 + v13Av - inss13, null, irrf13],
  ];
  if (descAviso) linhas.push(["Aviso Prévio não cumprido (desconto)", "30 dias", sal, null, descAviso]);
  if (modelo !== MODELOS[0]) linhas = linhas.filter(l => ((l[3] || l[4] || 0) !== 0) || l[0] === "Saldo de Salário");
  const mp = MULTA[modelo] || 0, sq = SAQUE[modelo] || 0;
  return { linhas, proventos: totalProv, descontos: totalDesc, liquido: totalProv - totalDesc, fgts, multa_pct: mp, multa: fgts * mp, saque_pct: sq, saque: fgts * sq,
    nota: NOTAS[modelo] || "", fim_aviso: fimTrab, fim_projecao: fimProj, dias_aviso: diasTotal };
}

// ---------------- banco de horas ----------------
export const TIPOS_BANCO = ["Crédito (mais)", "Débito (menos)"];
export const sinal = tipo => (String(tipo).startsWith("Cr") ? 1 : -1);
export function hm(m) { m = Math.trunc(m || 0); return (m < 0 ? "-" : "") + String(Math.floor(Math.abs(m) / 60)).padStart(2, "0") + ":" + String(Math.abs(m) % 60).padStart(2, "0"); }
export function parseHHMM(t) {
  const p = String(t || "").trim().split(":"); if (p.length !== 2) return null;
  const h = Number(p[0]), m = Number(p[1]); if (!Number.isInteger(h) || !Number.isInteger(m)) return null;
  return h >= 0 && m >= 0 && m < 60 ? h * 60 + m : null;
}
export const limitesMes = (ano, mes) => [iso(ano, mes, 1), iso(ano, mes, diasNoMes(ano, mes))];
export function saldoAntes(lancs, fid, ano, mes) {
  const ini = iso(ano, mes, 1);
  return lancs.filter(l => String(l.func_id) === String(fid) && l.data < ini).reduce((s, l) => s + sinal(l.tipo) * l.minutos, 0);
}
export function resumoBanco(lancs, fsPorId, ano, mes) {
  const [ini, fim] = limitesMes(ano, mes), por = {};
  lancs.filter(l => l.data <= fim && fsPorId[l.func_id]).forEach(l => {
    const f = fsPorId[l.func_id], x = (por[l.func_id] ||= { func_id: l.func_id, matricula: f.matricula, nome: f.nome, unidade: f.unidade, anterior: 0, credito: 0, debito: 0 });
    if (l.data < ini) x.anterior += sinal(l.tipo) * l.minutos; else if (sinal(l.tipo) > 0) x.credito += l.minutos; else x.debito += l.minutos;
  });
  return Object.values(por).map(x => ({ ...x, saldo: x.anterior + x.credito - x.debito })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

// ---------------- calculadora de HE ----------------
export const TIPOS_CALC = { "Hora Extra 50%": 1.5, "Hora Extra 100%": 2.0, "Hora Extra Noturna": 2.35, "Adicional Noturno": 1.35 };
export function calcHE(salario, tipo, minutos, par) {
  const vh = salario / 220 * TIPOS_CALC[tipo], total = vh * (minutos / 60);
  const reflexo = (tipo === "Hora Extra 100%" || tipo === "Hora Extra Noturna") ? total / 26 * 4 : 0;
  return { valor_hora: vh, total, reflexo, receber: total + reflexo, encargos: (total + reflexo) * getp(par, "he.encargos") };
}

// ---------------- contrato de experiência ----------------
export const STATUS_EXP = ["EM ANDAMENTO", "APROVADO", "NÃO APROVADO", "CANCELADO"];
export const datasExp = (adm, dias) => [addDias(adm, dias === 60 ? 29 : 44), addDias(adm, dias === 60 ? 59 : 89)];

// ---------------- relatórios ----------------
export function avosCesta(adm, ano) {
  if (!adm) return null;
  const [a, m, d] = ymd(adm);
  if (a < ano) return 12; if (a > ano) return 0;
  return 12 - m + (diasNoMes(a, m) - d + 1 >= 15 ? 1 : 0);
}
export const valorCesta = (valor, avos) => Number(((valor || 0) / 12 * (avos || 0) + 1e-9).toFixed(2));
export function cestaNatal(ativos, ano) {
  const cont = {}, linhas = [];
  [...ativos].sort((a, b) => (a.unidade || "").localeCompare(b.unidade || "", "pt-BR") || a.nome.localeCompare(b.nome, "pt-BR")).forEach(f => {
    const u = f.unidade || ""; cont[u] = (cont[u] || 0) + 1;
    linhas.push({ "NOME COMPLETO": f.nome, "UNIDADE": u, "TURNOS": f.turno || "", "QUANTIDADE": cont[u], "ADMISSÃO": f.admissao || "", "AVOS": avosCesta(f.admissao, ano) });
  });
  return { linhas, cont };
}
export function dayOff(ativos) {
  return ativos.filter(f => f.data_nasc && f.unidade).map(f => ({ UNIDADE: f.unidade.toUpperCase(), _m: +f.data_nasc.slice(5, 7), MÊS: MESES_MAI[+f.data_nasc.slice(5, 7) - 1], NOME: f.nome, ADMISSÃO: f.admissao || "", ANIVERSÁRIO: f.data_nasc }))
    .sort((a, b) => a.UNIDADE.localeCompare(b.UNIDADE, "pt-BR") || a._m - b._m || a.NOME.localeCompare(b.NOME, "pt-BR"));
}
export const ORDEM_FONSECA = ["DBSB MATRIZ", "3 AB MATRIZ", "3 AB FILIAL"];
export function fonseca(fs, empresas) {
  const ordem = Object.fromEntries(empresas.map((e, i) => [e, i]));
  return fs.filter(f => !f.demissao && f.empresa in ordem).sort((a, b) => ordem[a.empresa] - ordem[b.empresa] || a.nome.localeCompare(b.nome, "pt-BR"))
    .map(f => ({ CNPJ: f.empresa, "NOME COMPLETO": f.nome, MATRICULA: f.matricula, "ADMISSÃO": f.admissao || "", CARGO: f.cargo, "DATA DE NASCIMENTO": f.data_nasc || "", CPF: f.cpf, SALARIO: f.salario ?? null }));
}
export const CAB_FONSECA = ["Dta_Cad", "Nome_Empresa", "Nro_Docto_Empresa", "Nome_Funcionario", "Nro_CPF", "Dta_Admissao", "Dta_Demissao", "Dsc_CBO", "Matricula", "Dsc_Setor", "Dsc_Funcao", "Afastado"];
export function fonsecaNovo(fs, empresas, incluirDesligados, empDados, cargoDados, afastadoHoje) {
  const ordem = Object.fromEntries(empresas.map((e, i) => [e, i]));
  return fs.filter(f => f.empresa in ordem && (incluirDesligados || !f.demissao)).sort((a, b) => ordem[a.empresa] - ordem[b.empresa] || a.nome.localeCompare(b.nome, "pt-BR")).map(f => {
    const e = empDados[f.empresa], c = cargoDados[f.cargo || ""], mat = f.matricula || "";
    return { Dta_Cad: f.cadastro || f.admissao || "", Nome_Empresa: e?.razao_social || f.empresa, Nro_Docto_Empresa: e?.cnpj || "", Nome_Funcionario: f.nome, Nro_CPF: f.cpf || "",
      Dta_Admissao: f.admissao || "", Dta_Demissao: f.demissao || "", Dsc_CBO: c?.cbo || "", Matricula: String(mat).startsWith("SEM-") ? "" : mat, Dsc_Setor: c?.setor || "",
      Dsc_Funcao: c?.funcao || f.cargo || "", Afastado: f.demissao ? (f.motivo || "").toUpperCase() : (afastadoHoje(f.id) ? "AFASTADO" : "") };
  });
}
export function lifecard(ativos, regras, valor) {
  const grupo = e => (e === "DBSB MATRIZ" ? 0 : e === "3 AB MATRIZ" ? 1 : e === "3 AB FILIAL" ? 3 : 2);
  return [...ativos].sort((a, b) => grupo(a.empresa || "") - grupo(b.empresa || "") || a.nome.localeCompare(b.nome, "pt-BR")).map(f => {
    const emp = (f.empresa || "") === "" || f.empresa === "SEM REGISTRO" ? "3 AB MATRIZ" : f.empresa;
    return { "NOME COMPLETO": f.nome, CPF: f.cpf || "", UNIDADE: f.unidade || "", "DATA DE NASC": f.data_nasc || "", CNPJ: emp, SINDICATO: regras[`F:${f.id}`] || regras[`E:${emp}`] || "", VALOR: valor };
  });
}

// ---------------- alteração de cargo/salário ----------------
export const MOTIVOS = ["DISSÍDIO", "PROMOÇÃO", "OUTRO"];
export function previaReajuste(fs, pct, cargos = [], unidades = [], empresas = []) {
  const out = [];
  fs.filter(f => !f.demissao && f.salario > 0).sort((a, b) => (a.empresa || "").localeCompare(b.empresa || "", "pt-BR") || a.nome.localeCompare(b.nome, "pt-BR")).forEach(f => {
    if ((cargos.length && !cargos.includes(f.cargo)) || (unidades.length && !unidades.includes(f.unidade)) || (empresas.length && !empresas.includes(f.empresa))) return;
    const novo = r2(f.salario * (1 + pct / 100));
    if (novo !== f.salario) out.push({ id: f.id, nome: f.nome, cargo: f.cargo, unidade: f.unidade, empresa: f.empresa, salario_atual: f.salario, salario_novo: novo, diferenca: r2(novo - f.salario) });
  });
  return out;
}
// Só a alteração mais recente (não desfeita) de cada pessoa pode ser desfeita, e só se o cadastro ainda estiver igual.
export function podeDesfazer(hist, hid, atualDe) {
  const h = hist.find(x => x.id === hid); if (!h) return [false, "Alteração não encontrada."];
  if (h.desfeita_em) return [false, "Esta alteração já foi desfeita."];
  const ult = hist.filter(x => String(x.func_id) === String(h.func_id) && !x.desfeita_em).sort((a, b) => Number(b.seq ?? 0) - Number(a.seq ?? 0))[0];
  if (ult.id !== hid) return [false, "Só dá para desfazer a alteração mais recente da pessoa. Desfaça primeiro a mais nova."];
  const at = atualDe(h.func_id);
  if (!at || at.cargo !== h.cargo_novo || at.salario !== h.salario_novo) return [false, "O cargo ou o salário atual já não é o desta alteração (foi mudado depois, em outra tela). Confira no cadastro do funcionário."];
  return [true, ""];
}
