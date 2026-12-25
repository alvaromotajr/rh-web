// Arquivos Excel no modelo do DP (folha, adiantamento, pagamento de salário, recibos). Usa ExcelJS, carregado só quando precisa.
import { COLUNAS, COLUNAS_DINHEIRO, r2, extenso } from "./pagamento.js";

const MESES = ["JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"];
const BRL = '_("R$"* #,##0.00_);_("R$"* \\(#,##0.00\\);_("R$"* "-"??_);_(@_)';
const FMT_FOLHA = '_-"R$"\\ * #,##0.00_-;\\-"R$"\\ * #,##0.00_-;_-"R$"\\ * "-"??_-;_-@_-';
const AZUL = "FF1F3864";

let _lib = null;
async function lib() {
  if (_lib) return _lib;
  if (!window.ExcelJS) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js"; s.onload = ok; s.onerror = () => no(new Error("Não consegui carregar o gerador de Excel (sem internet?).")); document.head.append(s); });
  return (_lib = window.ExcelJS);
}
export async function baixar(wb, nome) {
  const buf = await wb.xlsx.writeBuffer();
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  a.download = nome; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const fino = { style: "thin" }, medio = { style: "medium" };
const cabAzul = c => { c.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } };
  c.alignment = { horizontal: "center", vertical: "center", wrap_text: true, wrapText: true }; c.border = { top: fino, left: fino, bottom: fino, right: fino }; };

// ---------- folha ----------
const GRUPOS = [["NOME COMPLETO", "CARGO", "TURNO", "SALÁRIO"], ["AD NOT", "HE NOT", "H.E 50%", "H.E 100%"], ["PLR"], ["C. B."], ["DESC VT", "VT"], ["VR"], ["DESC ALIM."], ["FALTAS", "DSR"], ["MÉDICA", "DESC COOP."], ["ADIANT"], ["FÉRIAS"]];
const LARG = { "NOME COMPLETO": 29.86, "CARGO": 19.86, "TURNO": 9.57, "SALÁRIO": 10.43, "AD NOT": 9, "HE NOT": 13, "H.E 50%": 10, "H.E 100%": 11, "PLR": 9, "C. B.": 6.57, "DESC VT": 7.29, "VT": 9.14, "VR": 8,
  "DESC ALIM.": 10.71, "FALTAS": 9, "DSR": 8, "MÉDICA": 9.14, "DESC COOP.": 10, "ADIANT": 10.43, "FÉRIAS": 13 };
const CENTRO = new Set(["AD NOT", "HE NOT", "H.E 50%", "H.E 100%", "C. B.", "DESC VT", "FALTAS", "DSR", "FÉRIAS"]);

export async function folhaExcel(grupos, titulo, obs, cols = COLUNAS) {
  const E = await lib(), wb = new E.Workbook(), ws = wb.addWorksheet(titulo.slice(0, 31).replace(/[\\/?*[\]:]/g, "-"));
  const esq = new Set(), dir = new Set();
  GRUPOS.forEach(g => { const p = g.filter(c => cols.includes(c)); if (p.length) { esq.add(p[0]); dir.add(p[p.length - 1]); } });
  cols.forEach((c, j) => { ws.getColumn(j + 1).width = LARG[c] || 10; });
  let r = 1;
  const borda = (c, cab, ult) => ({ left: esq.has(c) ? medio : fino, right: dir.has(c) ? medio : fino, top: cab ? medio : fino, bottom: (cab || ult) ? medio : fino });
  grupos.forEach(([emp, linhas]) => {
    if (emp) { ws.mergeCells(r, 1, r, cols.length); const c = ws.getCell(r, 1); c.value = `${emp}  (${linhas.length})`; c.font = { name: "Calibri", size: 10, bold: true, color: { argb: AZUL } }; c.alignment = { horizontal: "left" }; r++; }
    cols.forEach((c, j) => { const cel = ws.getCell(r, j + 1); cel.value = c; cel.font = { name: "Calibri", size: 9, bold: true, color: { argb: "FFFFFFFF" } };
      cel.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } }; cel.border = borda(c, true, false); cel.alignment = { horizontal: "center", vertical: "middle", wrapText: true }; });
    ws.getRow(r).height = 15.75; r++;
    linhas.forEach((l, i) => {
      cols.forEach((c, j) => {
        const cel = ws.getCell(r, j + 1), v = l[c]; cel.value = (v == null || v === "") ? null : v;
        cel.font = { name: "Calibri", size: 9 }; cel.border = borda(c, false, i === linhas.length - 1);
        if (i % 2 === 1) cel.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD9D9D9" } };
        if (COLUNAS_DINHEIRO.includes(c)) cel.numFmt = FMT_FOLHA;
        if (CENTRO.has(c)) cel.alignment = { horizontal: "center" };
      }); r++;
    });
    r++;
  });
  (obs ? obs.split("\n") : []).forEach(linha => {
    const t = linha.startsWith("OBS");
    if (t) linha = linha.replace(" (conferir antes de enviar à contabilidade)", "").toUpperCase().replace("22H E 05H", "22h e 05h");
    ws.mergeCells(r, 1, r, cols.length);
    for (let j = 1; j <= cols.length; j++) ws.getCell(r, j).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F3864" } };
    const c = ws.getCell(r, 1); c.value = linha; c.font = { name: "Calibri", size: 9, bold: t, color: { argb: t ? "FFFFFF00" : "FFFFFFFF" } }; c.alignment = { horizontal: "left" }; r++;
  });
  return wb;
}

// ---------- adiantamento ----------
// linhas: [{nome, salario, empresa, valor, desc}] ; mostrarDesc: há desconto de antecipação
export async function adiantExcel(linhas, { dataPag, mesRef, mostrarDesc }) {
  const E = await lib(), wb = new E.Workbook(), ws = wb.addWorksheet("AS");
  const cab = ["NOME COMPLETO", "SALÁRIO BASE", "EMPRESA", "ADIANTAMENTO SALÁRIO", ...(mostrarDesc ? ["DESC. ANTECIPAÇÃO", "VALOR A PAGAR"] : [])];
  cab.forEach((c, j) => { cabAzul(ws.getCell(1, j + 1)); ws.getCell(1, j + 1).value = c; ws.getColumn(j + 1).width = [34, 16, 18, 24, 20, 16][j]; });
  linhas.forEach((l, i) => {
    const v = [l.nome, l.salario, l.empresa, l.valor, ...(mostrarDesc ? [l.desc || 0, r2(l.valor - (l.desc || 0))] : [])];
    v.forEach((x, j) => { const c = ws.getCell(i + 2, j + 1); c.value = x; if (j === 1 || j === 3 || j >= 4) c.numFmt = '"R$" #,##0.00'; });
  });
  const tot = {}; linhas.forEach(l => { tot[l.empresa] = r2((tot[l.empresa] || 0) + (mostrarDesc ? l.valor - (l.desc || 0) : l.valor)); });
  ws.getCell("I1").value = "DATA PAGAMENTO:"; ws.getCell("J1").value = dataPag; ws.getCell("I2").value = "MÊS REF:"; ws.getCell("J2").value = mesRef;
  ws.getCell("I3").value = "RESUMO POR EMPRESA"; ws.getCell("J3").value = "VALOR TOTAL"; cabAzul(ws.getCell("I3")); cabAzul(ws.getCell("J3"));
  Object.entries(tot).sort().forEach(([e, v], k) => { ws.getCell(4 + k, 9).value = e; const c = ws.getCell(4 + k, 10); c.value = v; c.numFmt = '"R$" #,##0.00'; });
  ws.getColumn(9).width = 22; ws.getColumn(10).width = 16;
  return wb;
}

// ---------- pagamento de salário ----------
export async function salarioExcel(linhas, { empresa, ano, mes }) {
  const E = await lib(), wb = new E.Workbook(), ws = wb.addWorksheet("SALARIO");
  const dinheiro = c => { c.numFmt = '"R$" #,##0.00'; };
  if (empresa) {
    ["NOME", "AJUDA DE CUSTO", "DESCONTOS", "VALOR TOTAL"].forEach((c, j) => { const x = ws.getCell(1, j + 1); x.value = c; cabAzul(x); ws.getColumn(j + 1).width = [36, 18, 16, 16][j]; });
    linhas.forEach((l, i) => [l.nome, l.ajuda_custo, l.descontos, l.valor_total].forEach((v, j) => { const c = ws.getCell(i + 2, j + 1); c.value = v; if (j) dinheiro(c); }));
    const n = linhas.length + 3; ws.getCell(n, 1).value = "TOTAL";
    [["ajuda_custo", 2], ["descontos", 3], ["valor_total", 4]].forEach(([k, col]) => { const c = ws.getCell(n, col); c.value = r2(linhas.reduce((s, l) => s + (+l[k] || 0), 0)); dinheiro(c); });
    return wb;
  }
  ["NOME COMPLETO", "EMPRESA", "AJUDA DE CUSTO", "DESCONTOS", "VALOR TOTAL"].forEach((c, j) => { const x = ws.getCell(1, j + 1); x.value = c; cabAzul(x); ws.getColumn(j + 1).width = [36, 18, 18, 16, 16][j]; });
  linhas.forEach((l, i) => [l.nome, l.empresa, l.ajuda_custo, l.descontos, l.valor_total].forEach((v, j) => { const c = ws.getCell(i + 2, j + 1); c.value = v; if (j > 1) dinheiro(c); }));
  ws.getCell("G1").value = "MÊS REF:"; ws.getCell("H1").value = `${String(mes).padStart(2, "0")}/${ano}`;
  ws.getCell("G3").value = "RESUMO POR EMPRESA"; ws.getCell("H3").value = "VALOR TOTAL"; cabAzul(ws.getCell("G3")); cabAzul(ws.getCell("H3"));
  const tot = {}; linhas.forEach(l => { tot[l.empresa] = r2((tot[l.empresa] || 0) + (+l.valor_total || 0)); });
  Object.entries(tot).sort().forEach(([e, v], k) => { ws.getCell(4 + k, 7).value = e; const c = ws.getCell(4 + k, 8); c.value = v; dinheiro(c); });
  ws.getColumn(7).width = 22; ws.getColumn(8).width = 16;
  return wb;
}

// ---------- recibos (dois por linha, no modelo do DP) ----------
const nomeBonito = n => n.split(" ").map(p => ["da", "de", "do", "das", "dos", "e"].includes(p.toLowerCase()) ? p.toLowerCase() : p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(" ");
export async function recibosExcel(recs, { ano, mes, empresaTxt, endereco }) {
  const E = await lib(), wb = new E.Workbook(), ws = wb.addWorksheet(`${MESES[mes - 1].slice(0, 3)} ${ano}`);
  ws.views = [{ showGridLines: false }];
  if (!recs.length) { ws.getCell("A1").value = "Nenhum funcionário nesta empresa."; return wb; }
  const n = Math.max(4, ...recs.map(r => r.prov.length), ...recs.map(r => r.desc.length));
  [27, 15, 2, 27, 15, 3, 27, 15, 2, 27, 15].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  const F = (o = {}) => ({ name: "Calibri", size: 10, ...o }), altura = 8 + n + 7, quebras = [];
  const caixa = (r1, c1, r2_, c2) => { for (let r = r1; r <= r2_; r++) for (let c = c1; c <= c2; c++) ws.getCell(r, c).border = { top: fino, left: fino, bottom: fino, right: fino }; };
  const moldura = (r1, c1, r2_, c2) => { for (let r = r1; r <= r2_; r++) for (let c = c1; c <= c2; c++) { const b = { ...(ws.getCell(r, c).border || {}) };
    if (c === c1) b.left = medio; if (c === c2) b.right = medio; if (r === r1) b.top = medio; if (r === r2_) b.bottom = medio; ws.getCell(r, c).border = b; } };
  recs.forEach((rec, i) => {
    const r0 = 2 + Math.floor(i / 2) * (altura + 1), c0 = i % 2 === 0 ? 1 : 7;
    const mescla = (r, ca, cb, valor, font, al) => { ws.mergeCells(r, ca, r, cb); const c = ws.getCell(r, ca); c.value = valor; c.font = font || F(); c.alignment = al || { horizontal: "left", vertical: "middle" }; return c; };
    const ctr = { horizontal: "center", vertical: "middle", wrapText: true };
    mescla(r0, c0, c0 + 4, "RECIBO DE PAGAMENTO", F({ size: 14, bold: true }), ctr); ws.getRow(r0).height = 34;
    mescla(r0 + 1, c0, c0 + 4, `Recebi da ${empresaTxt.replace(/[. ]+$/, "")}.`);
    mescla(r0 + 2, c0, c0 + 4, `Endereço: ${endereco}`);
    const a = ws.getCell(r0 + 4, c0); a.value = "A importância de:"; a.font = F(); a.alignment = { vertical: "middle" };
    mescla(r0 + 4, c0 + 1, c0 + 4, extenso(rec.liquido), F(), { horizontal: "left", vertical: "middle", wrapText: true }); ws.getRow(r0 + 4).height = 30;
    const rf = ws.getCell(r0 + 5, c0); rf.value = "Referente:"; rf.font = F({ bold: true });
    mescla(r0 + 5, c0 + 1, c0 + 4, `${MESES[mes - 1]}/${ano}`);
    mescla(r0 + 7, c0, c0 + 1, "SALARIOS", F({ bold: true }), ctr); mescla(r0 + 7, c0 + 3, c0 + 4, "DESCONTOS", F({ bold: true }), ctr);
    for (let k = 0; k < n; k++) {
      const r = r0 + 8 + k;
      if (k < rec.prov.length) { const x = ws.getCell(r, c0); x.value = rec.prov[k][0]; x.font = F(); const v = ws.getCell(r, c0 + 1); v.value = rec.prov[k][1]; v.numFmt = BRL; v.font = F(); }
      if (k < rec.desc.length) { const x = ws.getCell(r, c0 + 3); x.value = rec.desc[k][0]; x.font = F(); const v = ws.getCell(r, c0 + 4); v.value = rec.desc[k][1]; v.numFmt = BRL; v.font = F(); }
    }
    const rt = r0 + 8 + n, verm = F({ bold: true, color: { argb: "FFFF0000" } });
    [[c0, "TOTAL"], [c0 + 3, "TOTAL DESCONTOS"]].forEach(([c, t]) => { const x = ws.getCell(rt, c); x.value = t; x.font = verm; });
    [[c0 + 1, rec.total_prov], [c0 + 4, rec.total_desc]].forEach(([c, t]) => { const x = ws.getCell(rt, c); x.value = t; x.numFmt = BRL; x.font = verm; });
    caixa(r0 + 7, c0, rt, c0 + 1); caixa(r0 + 7, c0 + 3, rt, c0 + 4);
    const rr = rt + 2, tr = ws.getCell(rr, c0); tr.value = "TOTAL À RECEBER"; tr.font = F({ bold: true }); tr.alignment = ctr;
    const lq = ws.getCell(rr, c0 + 1); lq.value = rec.liquido; lq.numFmt = BRL; lq.font = F({ bold: true }); caixa(rr, c0, rr, c0 + 1);
    const rs = rr + 3; for (let c = c0; c <= c0 + 2; c++) ws.getCell(rs, c).border = { bottom: fino };
    mescla(rs, c0 + 3, c0 + 4, "___/___/____", F(), ctr); mescla(rs + 1, c0, c0 + 2, nomeBonito(rec.nome), F(), ctr); mescla(rs + 1, c0 + 3, c0 + 4, "DATA", F(), ctr);
    moldura(r0, c0, r0 + 8 + n + 6, c0 + 4);
  });
  const pares = Math.ceil(recs.length / 2);
  for (let k = 2; k < pares; k += 2) quebras.push(2 + k * (altura + 1) - 1);
  ws.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  quebras.forEach(id => ws.getRow(id).addPageBreak());
  return wb;
}

// ---------- tabela simples (PLR etc.) ----------
export async function tabelaExcel(linhas, aba, colunas = null) {
  const E = await lib(), wb = new E.Workbook(), ws = wb.addWorksheet(aba.slice(0, 31));
  const cols = colunas || [...new Set(linhas.flatMap(l => Object.keys(l)))];
  cols.forEach((c, j) => { const x = ws.getCell(1, j + 1); x.value = c; cabAzul(x); ws.getColumn(j + 1).width = Math.max(12, String(c).length + 3); });
  linhas.forEach((l, i) => cols.forEach((c, j) => { const x = ws.getCell(i + 2, j + 1); x.value = l[c] ?? null; if (typeof l[c] === "number" && /R\$|VALOR|Valor|Proporcional|Bônus|TOTAL/.test(c)) x.numFmt = '"R$" #,##0.00'; }));
  ws.getColumn(1).width = 34;
  return wb;
}

// ---------- 13º: um bloco por empresa, com fórmulas e resumo ao lado ----------
const F8 = { name: "Calibri", size: 8 };
function blocos(E, nomeAba, colunas, linhas, totalKey) {
  const wb = new E.Workbook(), ws = wb.addWorksheet(nomeAba), letra = i => { let s = ""; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
  const mapa = Object.fromEntries(colunas.map((c, i) => [c.k, letra(i)])), n = colunas.length, grupos = new Map();
  linhas.forEach(l => { const e = l.EMPRESA || "SEM REGISTRO"; grupos.set(e, [...(grupos.get(e) || []), l]); });
  let r = 1; const resumo = [];
  grupos.forEach((ls, emp) => {
    colunas.forEach((c, i) => { const x = ws.getCell(r, i + 1); x.value = c.t; x.font = { ...F8, bold: true, color: { argb: "FFFFFFFF" } }; x.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } }; x.alignment = { horizontal: "center", vertical: "middle" }; });
    r++; const ini = r;
    ls.forEach(l => { colunas.forEach((c, i) => {
      const x = ws.getCell(r, i + 1); x.font = F8;
      if (c.f) { x.value = { formula: c.f(r, mapa).slice(1), result: undefined }; } else if (c.tp === "data" && /^\d\d\/\d\d\/\d{4}$/.test(l[c.k] || "")) { const [d, m, y] = l[c.k].split("/"); x.value = new Date(Date.UTC(+y, +m - 1, +d)); x.numFmt = "dd/mm/yyyy"; }
      else x.value = l[c.k] === "" ? null : l[c.k];
      if (c.tp === "brl") x.numFmt = FMT_FOLHA; else if (c.tp === "int" || c.tp === "emp" || c.tp === "data") x.alignment = { horizontal: "center" };
    }); r++; });
    const fim = r - 1;
    for (let rr = ini; rr <= fim; rr++) for (let i = 1; i <= n; i++) ws.getCell(rr, i).border = { left: i === 1 ? medio : undefined, right: i === n ? medio : undefined, top: rr === ini ? medio : undefined, bottom: rr === fim ? medio : undefined };
    resumo.push([emp, `SUM(${mapa[totalKey]}${ini}:${mapa[totalKey]}${fim})`]);
  });
  resumo.forEach(([emp, f], i) => { const a = ws.getCell(2 + i, n + 2), b = ws.getCell(2 + i, n + 3); a.value = emp; a.font = { ...F8, bold: true, color: { argb: "FFFFFFFF" } }; a.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } };
    b.value = { formula: f }; b.numFmt = FMT_FOLHA; b.font = { ...F8, bold: true, color: { argb: "FFFF0000" } }; });
  colunas.forEach((c, i) => { ws.getColumn(i + 1).width = c.k === "NOME" ? Math.max(c.w, Math.max(0, ...linhas.map(l => String(l.NOME || "").length)) * 0.95 + 2) : c.w; });
  ws.getColumn(n + 1).width = 3.3; ws.getColumn(n + 2).width = Math.max(12.5, Math.max(0, ...resumo.map(x => x[0].length)) * 1.1 + 2); ws.getColumn(n + 3).width = 12.5;
  return wb;
}
const C = (t, k, tp, w, f) => ({ t, k, tp, w, f });
export async function decimoPrevistoExcel(linhas) {
  const E = await lib();
  const L = linhas.map(l => ({ ...l, "1ª PARC": l["1ª PARCELA"], "2ª PARC (C/ INSS)": l["2ª PARCELA (C/ INSS)"], "ANT 13º": l["ANTECIPADO 13º"] }));
  return blocos(E, "DEC", [C("NOME", "NOME", "txt", 25.9), C("ADMISSÃO", "ADMISSÃO", "data", 11), C("SALÁRIO", "SALÁRIO", "brl", 11), C("AVOS", "AVOS", "int", 4.7), C("VALOR 13º", "VALOR 13º", "brl", 11.1),
    C("1ª PARC", "1ª PARC", "brl", 11), C("2ª PARC (C/ INSS)", "2ª PARC (C/ INSS)", "brl", 12.6), C("TOTAL BRUTO", "TOTAL BRUTO", "brl", 10.7, (r, m) => `=${m["1ª PARC"]}${r}+${m["2ª PARC (C/ INSS)"]}${r}`),
    C("ANT 13º", "ANT 13º", "brl", 9.9), C("VALOR LÍQUIDO", "VALOR LÍQUIDO", "brl", 11.9, (r, m) => `=${m["TOTAL BRUTO"]}${r}-${m["ANT 13º"]}${r}`), C("DATA ANTECIPAÇÃO", "DATA ANTECIPAÇÃO", "data", 14.6), C("EMPRESA", "EMPRESA", "emp", 12)], L, "VALOR LÍQUIDO");
}
export async function decimoFechadoExcel(parcela, linhas) {
  const E = await lib(), p = `${parcela}ª PARC`;
  return blocos(E, `${parcela}ª PARCELA`, [C("NOME", "NOME", "txt", 25.9), C("SALÁRIO", "SALÁRIO", "brl", 11), C(`${p} (CONTABILIDADE)`, "VALOR", "brl", 19), C(`ANT ${p}`, "ANTECIPADO", "brl", 12),
    C("DATA ANTECIPAÇÃO", "DATA ANTECIPAÇÃO", "data", 14.6), C("A PAGAR", "A PAGAR", "brl", 12, (r, m) => `=${m.VALOR}${r}-${m.ANTECIPADO}${r}`), C("EMPRESA", "EMPRESA", "emp", 12)], linhas, "A PAGAR");
}

// ================= etapa 5 =================
const BRL2 = '"R$" #,##0.00';
const bordaTodas = { top: fino, left: fino, bottom: fino, right: fino };

// Simulação de rescisão (valores prontos; para mudar, refaça a simulação na tela)
export async function rescisaoExcel(r, cab) {
  const E = await lib(), wb = new E.Workbook(), ws = wb.addWorksheet("SIMULAÇÃO");
  ws.columns = [{ width: 40 }, { width: 18 }, { width: 16 }, { width: 16 }, { width: 16 }];
  ws.mergeCells("A1:E1"); const t = ws.getCell("A1"); t.value = "SIMULAÇÃO DE RESCISÃO"; t.font = { bold: true, size: 14 }; t.alignment = { horizontal: "center" };
  cab.forEach(([k, v], i) => { const a = ws.getCell(3 + i, 1), b = ws.getCell(3 + i, 2); a.value = k; a.font = { bold: true }; b.value = v; if (typeof v === "number" && /alário/.test(k)) b.numFmt = BRL2; b.alignment = { horizontal: "left" }; });
  let row = 4 + cab.length;
  ["Verbas / Destaques", "Referência", "Base", "Proventos", "Descontos"].forEach((c, j) => { const x = ws.getCell(row, j + 1); x.value = c; cabAzul(x); });
  r.linhas.forEach((l, i) => l.forEach((v, j) => { const x = ws.getCell(row + 1 + i, j + 1); x.value = v ?? null; x.border = bordaTodas; if (j >= 2 && typeof v === "number") x.numFmt = BRL2; }));
  row += r.linhas.length + 2;
  [["Total de proventos", r.proventos], ["Total de descontos", r.descontos], ["VALOR LÍQUIDO", r.liquido], [null, null], ["Saldo FGTS estimado", r.fgts],
    [`Multa rescisória (${Math.round(r.multa_pct * 100)}%)`, r.multa], [`FGTS para saque (${Math.round(r.saque_pct * 100)}%)`, r.saque]].forEach(([k, v], i) => {
    if (k == null) return; const a = ws.getCell(row + i, 1), b = ws.getCell(row + i, 4); a.value = k; a.font = { bold: true }; b.value = v; b.numFmt = BRL2; b.font = { bold: true }; });
  ws.getCell(row + 8, 1).value = "Simulação com as regras gerais da CLT e as tabelas de INSS e IRRF dos Parâmetros. Confirme com a contabilidade antes de pagar.";
  ws.getCell(row + 8, 1).font = { italic: true, size: 9 };
  return wb;
}

// Controle de horas do funcionário no mês (modelo da planilha do DP)
export async function controleHorasExcel(func, lancs, anterior, ano, mes, hm) {
  const E = await lib(), wb = new E.Workbook(), ws = wb.addWorksheet(MESES[mes - 1].slice(0, 3));
  const N = { name: "Calibri", size: 10, bold: true }, F = { name: "Calibri", size: 10 }, centro = { horizontal: "center", vertical: "middle", wrapText: true };
  [6, 38, 10, 10, 9, 11, 11, 14, 14].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  ws.mergeCells("A1:I1"); const t = ws.getCell("A1"); t.value = "CONTROLE DE HORAS"; t.font = { name: "Calibri", size: 14, bold: true }; t.alignment = centro;
  ws.getCell("A2").value = "NOME:"; ws.getCell("B2").value = func.nome; ws.getCell("G2").value = MESES[mes - 1]; ws.getCell("A3").value = `UNIDADE: ${func.unidade || ""}`;
  ["A2", "B2", "G2", "A3"].forEach(c => { ws.getCell(c).font = N; });
  ["A4:A5", "B4:B5", "C4:C5", "D4:D5", "E4:E5", "F4:G5", "H4:H5", "I4:I5"].forEach(r => ws.mergeCells(r));
  [["A4", "DIA"], ["B4", "MOTIVO"], ["C4", "ENTRADA"], ["D4", "SAÍDA"], ["E4", "HORAS"], ["F4", "TEMPO"], ["H4", "VISTO SUPER."], ["I4", "VISTO FUNC."]].forEach(([c, v]) => { ws.getCell(c).value = v; });
  ws.getCell("F6").value = "Mais"; ws.getCell("G6").value = "Menos";
  for (let r = 4; r <= 6; r++) for (let c = 1; c <= 9; c++) { const x = ws.getCell(r, c); x.border = bordaTodas; x.font = N; x.alignment = centro; x.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD9D9D9" } }; }
  const dias = new Date(Date.UTC(ano, mes, 0)).getUTCDate(), porDia = {}; lancs.forEach(l => { (porDia[+l.data.slice(8)] ||= []).push(l); });
  const sn = x => (String(x.tipo).startsWith("Cr") ? 1 : -1); let cred = 0, deb = 0;
  for (let d = 1; d <= 31; d++) {
    const r = 6 + d; ws.getCell(r, 1).value = d;
    for (let c = 1; c <= 9; c++) { const x = ws.getCell(r, c); x.border = bordaTodas; x.font = F; x.alignment = { horizontal: c === 2 ? "left" : "center" }; }
    const it = porDia[d] || []; if (d > dias || !it.length) continue;
    ws.getCell(r, 2).value = it.map(i => i.motivo).filter(Boolean).join(" / ") || null;
    ws.getCell(r, 3).value = it.find(i => i.entrada)?.entrada || null; ws.getCell(r, 4).value = it.find(i => i.saida)?.saida || null;
    const c_ = it.filter(i => sn(i) > 0).reduce((s, i) => s + i.minutos, 0), d_ = it.filter(i => sn(i) < 0).reduce((s, i) => s + i.minutos, 0); cred += c_; deb += d_;
    [[6, c_], [7, d_]].forEach(([col, v]) => { if (v) { const x = ws.getCell(r, col); x.value = v / 1440; x.numFmt = "[h]:mm"; } });
  }
  ws.getCell("F38").value = "Crédito"; ws.getCell("G38").value = "Débito"; ws.mergeCells("A38:B38"); ws.mergeCells("A39:D39");
  ws.getCell("A39").value = "Total acumulado: (total mês anterior -/+ mês atual)";
  ws.getCell("F39").value = cred / 1440; ws.getCell("G39").value = deb / 1440; ws.getCell("F39").numFmt = ws.getCell("G39").numFmt = "[h]:mm";
  [[40, "TOTAL MÊS", cred - deb], [41, "SALDO ANTERIOR", anterior], [42, "SALDO ACUMULADO", anterior + cred - deb]].forEach(([r, rot, v]) => { ws.mergeCells(r, 4, r, 5); ws.getCell(r, 4).value = rot; ws.getCell(r, 6).value = hm(v); });
  for (let r = 38; r <= 42; r++) for (let c = 1; c <= 9; c++) ws.getCell(r, c).font = (r === 38 || r === 40 || r === 42 || c === 1 || c === 4) ? N : F;
  ["F38", "G38", "F39", "G39", "F40", "F41", "F42", "D40", "D41", "D42"].forEach(c => { ws.getCell(c).alignment = centro; });
  ws.getCell("B45").value = "Assinatura Funcionário"; ws.getCell("F45").value = "Assinatura Responsável";
  ["B45", "F45"].forEach(c => { ws.getCell(c).alignment = { horizontal: "center" }; ws.getCell(c).font = F; });
  ["B", "C", "D", "F", "G", "H", "I"].forEach(c => { ws.getCell(`${c}44`).border = { bottom: fino }; });
  ws.pageSetup = { fitToPage: true, fitToWidth: 1, fitToHeight: 1 };
  return wb;
}

// Cesta de Natal com fórmulas (mude o valor da cesta ou os avos e recalcula)
export async function cestaExcel(linhas, cont, valor) {
  const E = await lib(), wb = new E.Workbook(), ws = wb.addWorksheet("NATAL"), f9 = { name: "Calibri", size: 9 }, f9b = { ...f9, bold: true };
  ["NOME COMPLETO", "UNIDADE", "TURNOS", "QUANTIDADE", "ADMISSÃO", "AVOS", "VALOR A RECEBER"].forEach((t, j) => { const c = ws.getCell(1, j + 1); c.value = t; c.font = { ...f9b, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } }; c.alignment = { horizontal: "center", vertical: "middle" }; });
  const n = linhas.length, us = Object.keys(cont), rVal = n + 2 + us.length + 4;
  linhas.forEach((l, i) => { const r = i + 2;
    ["NOME COMPLETO", "UNIDADE", "TURNOS", "QUANTIDADE", "ADMISSÃO", "AVOS"].forEach((k, j) => { const c = ws.getCell(r, j + 1); let v = l[k]; if (k === "ADMISSÃO" && v) v = new Date(v + "T00:00:00Z"), c.numFmt = "dd/mm/yyyy"; c.value = v === "" ? null : v; c.font = f9; if (j >= 3) c.alignment = { horizontal: "center" }; });
    const g = ws.getCell(r, 7); g.value = { formula: `ROUND($B$${rVal}/12*F${r},2)` }; g.font = f9; g.numFmt = BRL2; });
  let r = n + 3;
  us.forEach(u => { ws.getCell(r, 1).value = `TOTAL ${u}`; ws.getCell(r, 1).font = f9b; ws.getCell(r, 4).value = cont[u]; ws.getCell(r, 4).font = f9b;
    const v = ws.getCell(r, 7); v.value = { formula: `SUMIF($B$2:$B$${n + 1},"${u.replace(/"/g, '""')}",$G$2:$G$${n + 1})` }; v.font = f9b; v.numFmt = BRL2; r++; });
  ws.getCell(r, 4).value = { formula: `SUM(D${n + 3}:D${r - 1})` }; ws.getCell(r, 4).font = f9b;
  const t = ws.getCell(r, 7); t.value = { formula: `SUM(G2:G${n + 1})` }; t.font = f9b; t.numFmt = BRL2;
  ws.getCell(rVal, 1).value = "VALOR DA CESTA (altere aqui)"; ws.getCell(rVal, 1).font = f9b;
  const c = ws.getCell(rVal, 2); c.value = +valor || 0; c.font = { ...f9b, color: { argb: "FFFF0000" } }; c.numFmt = BRL2;
  ws.getCell(rVal + 1, 1).value = "VALOR POR AVO (÷ 12)"; ws.getCell(rVal + 1, 1).font = f9b;
  const d = ws.getCell(rVal + 1, 2); d.value = { formula: `B${rVal}/12` }; d.font = f9b; d.numFmt = BRL2;
  [30.4, 22, 29, 13, 12, 8, 17].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  return wb;
}

// Listagem Lifecard: Calibri 9, cabeçalho azul, linhas alternadas e linha preta entre as empresas
export async function lifecardExcel(linhas) {
  const E = await lib(), wb = new E.Workbook(), ws = wb.addWorksheet("LF"), cols = ["NOME COMPLETO", "CPF", "UNIDADE", "DATA DE NASC", "CNPJ", "SINDICATO", "VALOR"];
  const larg = [35, 17, 13.4, 11.7, 11.1, 24.3, 11], centro = new Set(["CPF", "UNIDADE", "DATA DE NASC", "CNPJ", "VALOR"]), f9 = { name: "Calibri", size: 9 }, n = cols.length;
  const bd = (j, top, bottom) => ({ left: j === 1 ? medio : fino, right: j === n ? medio : fino, top, bottom });
  cols.forEach((c, j) => { const x = ws.getCell(1, j + 1); x.value = c; x.font = { ...f9, bold: true, color: { argb: "FFFFFFFF" } }; x.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } };
    x.alignment = { horizontal: "center", vertical: "middle", wrapText: true }; x.border = bd(j + 1, medio, medio); ws.getColumn(j + 1).width = larg[j]; });
  let r = 2, ig = 0, ant = null;
  linhas.forEach((l, k) => {
    if (ant !== null && l.CNPJ !== ant) { ws.mergeCells(r, 1, r, n); for (let j = 1; j <= n; j++) { const x = ws.getCell(r, j); x.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF262626" } }; x.border = bd(j, medio, medio); } r++; ig = 0; }
    ant = l.CNPJ; const prox = k + 1 < linhas.length ? linhas[k + 1].CNPJ : null;
    cols.forEach((c, j) => { const x = ws.getCell(r, j + 1); x.value = l[c] === "" ? null : l[c]; x.font = f9; x.border = bd(j + 1, r === 2 ? medio : (ig === 0 ? undefined : fino), prox === null ? medio : (prox !== ant ? undefined : fino));
      if (ig % 2 === 1) x.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD9D9D9" } }; if (centro.has(c)) x.alignment = { horizontal: "center" }; if (c === "VALOR" && typeof l[c] === "number") x.numFmt = BRL2; });
    r++; ig++;
  });
  return wb;
}
