// Dados do Início (painel). Cada bloco é independente: se a pessoa não tem permissão, o bloco fica null.
import * as dados from "./dados.js";
import * as fb from "./fb.js";
import * as R from "./regras.js";
import * as V from "./verbas.js";

const tenta = async f => { try { return await f(); } catch { return null; } };
const MES_ABR = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export async function carrega(ctx) {
  const hoje = R.hojeISO(), mesHoje = hoje.slice(0, 7);
  const [fsTodos, ferias, atest, afast, exp, banco, comSal] = await Promise.all([
    dados.funcionarios(ctx),
    ctx.pode("ferias") ? tenta(() => dados.consulta("ferias", ctx)) : null,
    ctx.pode("atestados") ? tenta(() => dados.consulta("atestados", ctx)) : null,
    ctx.pode("afast") ? tenta(() => dados.consulta("afastamentos", ctx)) : null,
    ctx.pode("exp") ? tenta(() => dados.consulta("experiencia", ctx)) : null,
    ctx.pode("banco") ? tenta(() => dados.consulta("banco_horas", ctx)) : null,
    ctx.verSalario ? tenta(() => dados.funcionariosComSalario(ctx)) : null]);
  const fs = fsTodos.filter(dados.ativo), porId = Object.fromEntries(fsTodos.map(f => [f.id, f]));
  const conta = campo => { const m = {}; fs.forEach(f => { const k = f[campo] || "(sem)"; m[k] = (m[k] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR")); };
  const D = { hoje, fs, total: fs.length, porEmpresa: conta("empresa"), porUnidade: conta("unidade"), alertas: [], ferias: null, afastados: null, exp: null, banco: null, massa: null };

  // admissões e desligamentos dos últimos 6 meses
  D.meses = []; const d0 = new Date(); 
  for (let i = 5; i >= 0; i--) { const d = new Date(d0.getFullYear(), d0.getMonth() - i, 1), c = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; D.meses.push({ c, rot: MES_ABR[d.getMonth()], adm: fsTodos.filter(f => (f.admissao || "").startsWith(c)).length, desl: fsTodos.filter(f => (f.demissao || "").startsWith(c)).length }); }
  D.admMes = D.meses[5].adm; D.deslMes = D.meses[5].desl;
  const ini12 = R.addDias(hoje, -365), desl12 = fsTodos.filter(f => f.demissao && f.demissao >= ini12 && f.demissao <= hoje).length;
  D.turnover = fs.length ? Math.round(desl12 / ((fs.length + desl12 / 2) || 1) * 1000) / 10 : 0;

  // tempo de casa
  const anos = f => f.admissao ? (R.diffDias(hoje, f.admissao) / 365.25) : null;
  D.casa = [["Até 1 ano", 0, 1], ["1 a 3 anos", 1, 3], ["3 a 5 anos", 3, 5], ["Mais de 5", 5, 999]].map(([t, a, b]) => [t, fs.filter(f => { const x = anos(f); return x != null && x >= a && x < b; }).length]);

  // aniversários (nascimento e tempo de empresa) nos próximos 30 dias
  const prox = (data) => { if (!data) return null; const [, m, d] = data.split("-"); let a = +hoje.slice(0, 4), alvo = `${a}-${m}-${d}`; if (alvo < hoje) alvo = `${a + 1}-${m}-${d}`; const n = R.diffDias(alvo, hoje); return { alvo, n }; };
  D.aniv = fs.map(f => ({ f, p: prox(f.data_nasc) })).filter(x => x.p && x.p.n <= 30).sort((a, b) => a.p.n - b.p.n).map(x => ({ nome: x.f.nome, alvo: x.p.alvo, n: x.p.n, unidade: x.f.unidade, mes: x.f.data_nasc.slice(5, 7) === hoje.slice(5, 7) }));
  D.anivMes = fs.filter(f => (f.data_nasc || "").slice(5, 7) === hoje.slice(5, 7)).sort((a, b) => a.data_nasc.slice(8).localeCompare(b.data_nasc.slice(8)));
  D.casaAniv = fs.map(f => ({ f, p: prox(f.admissao) })).filter(x => x.p && x.p.n <= 30 && +x.p.alvo.slice(0, 4) - +x.f.admissao.slice(0, 4) >= 1).sort((a, b) => a.p.n - b.p.n).map(x => ({ nome: x.f.nome, alvo: x.p.alvo, n: x.p.n, anos: +x.p.alvo.slice(0, 4) - +x.f.admissao.slice(0, 4) }));

  if (ferias) {
    const ok = ferias.filter(r => porId[r.func_id] && r.saida && r.retorno);
    D.emFerias = ok.filter(r => r.saida <= hoje && r.retorno > hoje).map(r => porId[r.func_id].nome);
    D.saem30 = ok.filter(r => r.saida > hoje && r.saida <= R.addDias(hoje, 30)).length;
    D.linhaFerias = ok.filter(r => r.retorno >= hoje && r.saida <= R.addDias(hoje, 90)).sort((a, b) => a.saida.localeCompare(b.saida)).slice(0, 6).map(r => ({ nome: porId[r.func_id].nome, saida: r.saida, retorno: r.retorno }));
    // férias vencendo: 1º período com menos de 30 dias lançados; limite = direito + 12 meses
    const por = {}; ferias.forEach(r => (por[r.func_id] ||= []).push(r));
    const anosPer = ferias.map(r => parseInt(r.periodo, 10)).filter(x => x > 1900), minAno = anosPer.length ? Math.min(...anosPer) : 0;
    D.venc = [];
    fs.filter(f => f.admissao).forEach(f => {
      // períodos antes do 1º período lançado no sistema são considerados já resolvidos (o histórico começa lá)
      const adm = +f.admissao.slice(0, 4), usados = {}; (por[f.id] || []).forEach(r => { const p = String(r.periodo || "").trim(); usados[p] = (usados[p] || 0) + (+r.dias || 0); });
      let per = ""; for (let k = Math.max(0, minAno - adm); k <= 60; k++) { const rot = `${adm + k}/${adm + k + 1}`; if ((usados[rot] || 0) < 30) { per = rot; break; } }
      const dir = per ? R.direitoEm(f.admissao, per) : null;
      if (!dir || dir > hoje) return;
      const limite = R.addDias(dir, 365), n = R.diffDias(limite, hoje);
      if (n <= 60) D.venc.push({ nome: f.nome, limite, n, periodo: per });
    });
    D.venc.sort((a, b) => a.n - b.n);
    D.venc.filter(v => v.n < 0 && v.n >= -365).slice(0, 4).forEach(v => D.alertas.push({ nivel: "urg", nome: v.nome, texto: `Férias vencidas desde ${R.brData(v.limite)} (período ${v.periodo})`, link: "#/ferias" }));
    const antigas = D.venc.filter(v => v.n < -365).length;
    if (antigas) D.alertas.push({ nivel: "prox", nome: `${antigas} pessoa(s) com período de férias antigo`, texto: "Sem férias lançadas há mais de 1 ano de atraso. Confira se falta lançar o histórico.", link: "#/ferias" });
    D.venc.filter(v => v.n >= 0).slice(0, 5).forEach(v => D.alertas.push({ nivel: v.n <= 30 ? "urg" : "prox", nome: v.nome, texto: `Férias vencem em ${v.n} dia(s), ${R.brData(v.limite)}`, link: "#/ferias" }));
  }
  if (atest || afast) {
    const lista = [];
    (atest || []).filter(a => a.retorno && a.data <= hoje && a.retorno > hoje && porId[a.func_id]).forEach(a => lista.push({ nome: porId[a.func_id].nome, ate: R.addDias(a.retorno, -1), tipo: "Atestado" }));
    (afast || []).filter(a => a.inicio <= hoje && (!a.retorno || a.retorno > hoje) && porId[a.func_id]).forEach(a => lista.push({ nome: porId[a.func_id].nome, ate: a.retorno ? R.addDias(a.retorno, -1) : null, tipo: a.tipo }));
    D.afastados = lista; D.voltam7 = lista.filter(x => x.ate && R.diffDias(x.ate, hoje) <= 7).length;
    lista.filter(x => x.ate && R.diffDias(x.ate, hoje) <= 7).forEach(x => D.alertas.push({ nivel: "prox", nome: x.nome, texto: `${x.tipo} termina em ${R.brData(x.ate)}`, link: "#/atestados" }));
  }
  if (exp) {
    D.exp = []; exp.filter(x => porId[x.func_id]?.admissao).forEach(x => {
      const f = porId[x.func_id], [d1, d2] = V.datasExp(f.admissao, +x.dias);
      [[d1, x.status1], [d2, x.status2]].forEach(([d, s]) => { const n = R.diffDias(d, hoje); if (s === "EM ANDAMENTO" && n >= 0 && n <= 15) D.exp.push({ nome: f.nome, d, n }); });
    });
    D.exp.sort((a, b) => a.n - b.n).forEach(x => D.alertas.push({ nivel: x.n <= 5 ? "urg" : "prox", nome: x.nome, texto: `Experiência vence em ${x.n} dia(s), ${R.brData(x.d)}`, link: "#/experiencia" }));
  }
  if (banco) {
    const [a, m] = [+hoje.slice(0, 4), +hoje.slice(5, 7)], res = V.resumoBanco(banco, Object.fromEntries(fs.map(f => [f.id, f])), a, m);
    D.banco = { saldo: res.reduce((s, x) => s + x.saldo, 0), altos: res.filter(x => Math.abs(x.saldo) > 2400).length };
  }
  if (comSal) { const at = comSal.filter(dados.ativo); D.massa = at.reduce((s, f) => s + (+f.salario || 0), 0); }
  if (ctx.admin) await tenta(async () => {
    const u = await fb.pega("parametros", "backup.ultimo"), d = u ? String(JSON.parse(u.valor)).slice(0, 10) : null, dias = d ? Math.floor((Date.now() - Date.parse(d)) / 864e5) : null;
    if (dias == null || dias >= 7) { D.backupDias = dias; D.alertas.push({ nivel: "urg", nome: "Backup", texto: dias == null ? "Nenhum backup baixado ainda" : `Último backup há ${dias} dias`, link: "#/backup" }); }
  });
  D.alertas.sort((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === "urg" ? -1 : 1));
  return D;
}
