// Mensagens do dia (aniversário, aviso de férias, retorno) e e-mail de confirmação de férias. Portado de mensagens.py.
// O site não envia e-mail sozinho (não tem servidor): ele monta a mensagem pronta para copiar / abrir no seu e-mail ou WhatsApp.
import * as R from "./regras.js";

export const TIPOS = { aniv: "🎂 Aniversário", ferias: "🏖 Aviso de férias", retorno: "🔔 Retorno de férias" };
export const PADRAO = {
  txt_aniv: "Olá, {nome}! 🎉 A {empresa} deseja um feliz aniversário! Muita saúde, paz e alegrias. Parabéns!",
  txt_ferias: "Olá, {nome}! Suas férias estão confirmadas: de {saida} a {retorno} ({dias} dias). Aproveite e descanse! Qualquer dúvida, fale com o Departamento Pessoal.",
  txt_retorno: "Olá, {nome}! Suas férias terminam em {retorno}. Você retorna ao trabalho em {volta}. Bom retorno!",
  assunto_aniv: "Feliz aniversário!", assunto_ferias: "Suas férias estão confirmadas", assunto_retorno: "Retorno das suas férias", dias_ferias: "7", dias_retorno: "2", ferias_assinatura: "Departamento Pessoal" };
export const cfg = (C, k) => (C && C[k] != null && C[k] !== "") ? C[k] : (PADRAO[k] ?? "");
const title = s => String(s || "").toLowerCase().replace(/(^|[^a-zà-ú0-9])([a-zà-ú])/g, (_, a, b) => a + b.toUpperCase());
const primeiro = nome => nome ? title(nome.split(/\s+/)[0]) : "";
export function texto(modelo, f, extra = {}) {
  const d = { nome: primeiro(f.nome), nome_completo: title(f.nome), empresa: f.empresa || "", ...extra };
  let falta = false; const r = modelo.replace(/\{(\w+)\}/g, (m, k) => { if (k in d) return d[k]; falta = true; return m; });
  return falta ? modelo : r;
}
export const idLog = (tipo, fid, chave, canal) => `${tipo}_${fid}_${chave}_${canal}`.replace(/[\/\\#?\[\]]/g, "-");
export function doDia(D, hoje) {   // hoje: 'AAAA-MM-DD'. D = {fs, ferias, cfg, log}
  const out = [], [a, m, d] = [+hoje.slice(0, 4), +hoje.slice(5, 7), +hoje.slice(8, 10)];
  const feito = (tipo, fid, chave) => Object.fromEntries(D.log.filter(l => l.tipo === tipo && String(l.func_id) === String(fid) && String(l.chave) === String(chave)).map(l => [l.canal, l.data]));
  const add = (tipo, f, chave, extra) => out.push({ tipo, func_id: f.id, nome: f.nome, empresa: f.empresa, unidade: f.unidade, telefone: f.telefone || "", email: f.email || "", chave: String(chave),
    assunto: cfg(D.cfg, "assunto_" + tipo), texto: texto(cfg(D.cfg, "txt_" + tipo), f, extra), feito: feito(tipo, f.id, chave) });
  D.fs.filter(f => !f.demissao && f.data_nasc).forEach(f => {
    const nm = +f.data_nasc.slice(5, 7), nd = +f.data_nasc.slice(8, 10); if (!nm || !nd) return;
    const bis = a % 4 === 0 && (a % 100 !== 0 || a % 400 === 0);
    const [dm, dd] = (nm === 2 && nd === 29 && !bis) ? [2, 28] : [nm, nd];
    if (dm === m && dd === d) add("aniv", f, a);
  });
  const df = parseInt(cfg(D.cfg, "dias_ferias")), dr = parseInt(cfg(D.cfg, "dias_retorno")), dfe = isNaN(df) ? 7 : df, dre = isNaN(dr) ? 2 : dr, pf = Object.fromEntries(D.fs.map(f => [f.id, f]));
  D.ferias.filter(r => (r.confirmada === 1 || r.confirmada === true) && pf[r.func_id] && !pf[r.func_id].demissao).forEach(r => {
    const f = pf[r.func_id], volta = R.addDias(r.retorno, 1), ex = { saida: R.brData(r.saida), retorno: R.brData(r.retorno), dias: r.dias, volta: R.brData(volta) };
    const ds = R.diffDias(r.saida, hoje), dv = R.diffDias(volta, hoje);
    if (ds >= 0 && ds <= dfe) add("ferias", f, r.id, ex);
    if (dv >= 0 && dv <= dre && hoje >= r.saida) add("retorno", f, r.id, ex);
  });
  return out;
}
export function linkWhatsapp(tel, txt) {
  let n = String(tel || "").replace(/\D/g, ""); if (n.length === 10 || n.length === 11) n = "55" + n; if (n.length < 12) return null;
  return `https://wa.me/${n}?text=${encodeURIComponent(txt)}`;
}
export const linkEmail = (para, assunto, corpo, cc) => `mailto:${encodeURIComponent(para)}?subject=${encodeURIComponent(assunto)}${cc ? `&cc=${encodeURIComponent(cc)}` : ""}&body=${encodeURIComponent(corpo)}`;

// ---------- confirmação de férias do mês (um e-mail por unidade) ----------
export const MESES = ["JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"];
export const COLS_FERIAS = ["COLABORADOR", "UNIDADE", "CARGO", "ADMISSÃO", "VENC. FÉRIAS", "PERÍODO REF.", "PROGRAMAÇÃO DE FÉRIAS", "DIAS", "SITUAÇÃO"];
const venc = (adm, periodo) => { const m = /(\d{4})\s*\/\s*(\d{4})/.exec(periodo || ""); if (!adm || !m) return ""; const a = +m[2], md = adm.slice(5); return md === "02-29" && !(a % 4 === 0 && (a % 100 !== 0 || a % 400 === 0)) ? `01/03/${a}` : `${adm.slice(8, 10)}/${adm.slice(5, 7)}/${a}`; };
export function feriasDoMes(D, ano, mes) {
  const ini = R.comp(ano, mes) + "-01", fim = `${R.comp(ano, mes)}-${String(R.ultimoDiaMes(ano, mes)).padStart(2, "0")}`, pf = Object.fromEntries(D.fs.map(f => [f.id, f])), out = {};
  D.ferias.filter(r => pf[r.func_id] && !pf[r.func_id].demissao && r.saida <= fim && r.retorno >= ini)
    .sort((a, b) => (pf[a.func_id].unidade || "").localeCompare(pf[b.func_id].unidade || "", "pt-BR") || pf[a.func_id].nome.localeCompare(pf[b.func_id].nome, "pt-BR")).forEach(r => {
      const f = pf[r.func_id], u = f.unidade || "(sem unidade)";
      (out[u] ||= []).push({ COLABORADOR: f.nome, UNIDADE: f.unidade || "", CARGO: f.cargo || "", "ADMISSÃO": R.brData(f.admissao), "VENC. FÉRIAS": venc(f.admissao, r.periodo), "PERÍODO REF.": r.periodo || "",
        "PROGRAMAÇÃO DE FÉRIAS": `${R.brCurta(r.saida)} a ${R.brCurta(r.retorno)}/${r.retorno.slice(2, 4)}`, DIAS: r.dias, "SITUAÇÃO": r.situacao || "" }); });
  return out;
}
const esc = s => String(s ?? "").replace(/[&<>"]/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));
export function emailFerias(linhas, ano, mes, dest, assinatura, hora = new Date().getHours()) {
  const saud = hora < 12 ? "Bom dia" : "Boa tarde", nome = (dest?.responsavel || "").trim(), mesTxt = `${MESES[mes - 1]}/${ano}`, ass = assinatura || "Departamento Pessoal";
  const cab = `${saud}${nome ? " " + nome : ""},`, intro = `Por favor me confirme as férias de ${MESES[mes - 1]}:`;
  const th = COLS_FERIAS.map(c => `<th style='border:1px solid #444;padding:4px 6px;background:#1F3864;color:#fff;font-size:12px'>${esc(c)}</th>`).join("");
  const tr = linhas.map(l => "<tr>" + COLS_FERIAS.map(c => `<td style='border:1px solid #444;padding:4px 6px;font-size:12px;text-align:center'>${esc(l[c])}</td>`).join("") + "</tr>").join("");
  const html = `<div style='font-family:Calibri,Arial,sans-serif;font-size:14px'><p>${cab}</p><p>${intro}</p><table style='border-collapse:collapse'><tr><th colspan='${COLS_FERIAS.length}' style='border:1px solid #444;padding:4px;background:#D9E1F2'>${mesTxt}</th></tr><tr>${th}</tr>${tr}</table><p>Obrigado!!</p><p>Att.,<br>${esc(ass).replace(/\n/g, "<br>")}</p></div>`;
  const txt = `${cab}\n\n${intro}\n\n` + linhas.map(l => COLS_FERIAS.map(c => l[c]).join(" | ")).join("\n") + `\n\nObrigado!!\n\nAtt.,\n${ass}`;
  return { assunto: `CONFIRMAÇÃO DE FÉRIAS - ${mesTxt}`, texto: txt, html };
}
