// Leitura dos recibos em PDF do contador (13º salário e recibo mensal). Usa o pdf.js, carregado só quando precisa.
// Primeiro remonta o texto "como na página" (linhas e colunas), depois acha CPF, nome e total líquido.
let _lib = null;
export async function carregaPdf() {
  if (_lib) return _lib;
  if (!window.pdfjsLib) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"; s.onload = ok; s.onerror = () => no(new Error("Não consegui carregar o leitor de PDF (sem internet?).")); document.head.append(s); });
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  return (_lib = window.pdfjsLib);
}

// Texto de cada página: itens agrupados por linha (y) e ordenados por x; buracos grandes viram vários espaços (coluna).
export async function textoPaginas(lib, buffer, { marca = false } = {}) {
  const pdf = await lib.getDocument({ data: new Uint8Array(buffer) }).promise, out = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const pg = await pdf.getPage(n), c = await pg.getTextContent();
    const itens = c.items.filter(i => i.str && i.str.trim() !== "").map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || 8 }));
    if (marca) {   // marca os valores da tabela de verbas: ⟦V⟧ = vencimento, ⟦D⟧ = desconto (pela posição na página)
      const cab = itens.filter(i => i.s.trim() === "Vencimentos").map(v => ({ y: v.y, v: v.x, d: (itens.find(d => d.s.trim() === "Descontos" && Math.abs(d.y - v.y) < 3) || {}).x })).filter(c => c.d != null);
      const ocs = itens.filter(i => /^Ocorr[êe]ncia/.test(i.s.trim()));
      itens.forEach(i => { if (!/^\d{1,3}(\.\d{3})*,\d{2}$/.test(i.s.trim())) return;
        const c = cab.filter(c => c.y > i.y).sort((a, b) => a.y - b.y)[0]; if (!c) return;
        const oc = ocs.filter(o => o.y < c.y && o.y < i.y + 400).sort((a, b) => b.y - a.y)[0]; if (oc && i.y <= oc.y + 1) return;   // abaixo da tabela: são os totais
        const fim = i.x + i.w; if (fim > c.d - 2) i.s = "⟦D⟧" + i.s.trim(); else if (fim > c.v + 2) i.s = "⟦V⟧" + i.s.trim(); });
    }
    itens.sort((a, b) => b.y - a.y || a.x - b.x);
    const linhas = [];
    for (const it of itens) { const l = linhas.find(l => Math.abs(l.y - it.y) < Math.max(2, it.h * 0.4)); if (l) l.it.push(it); else linhas.push({ y: it.y, it: [it] }); }
    linhas.sort((a, b) => b.y - a.y);
    out.push(linhas.map(l => {
      l.it.sort((a, b) => a.x - b.x);
      let t = "", fim = null;
      for (const it of l.it) {
        if (fim == null) t += it.s;
        else { const gap = it.x - fim, cw = Math.max(1, (it.w || 1) / Math.max(1, it.s.length)); t += (gap > cw * 1.5 ? " ".repeat(Math.max(2, Math.round(gap / cw))) : (gap > cw * 0.3 ? " " : "")) + it.s; }
        fim = it.x + (it.w || 0);
      }
      return t;
    }).join("\n"));
  }
  return out;
}
const num = s => Number(s.replace(/\./g, "").replace(",", "."));

// ---------- 13º salário (1ª ou 2ª parcela) ----------
export function ler13(paginas) {
  const out = [], vistos = new Set();
  for (const texto of paginas) {
    for (const t of texto.split(/(?=^\s*\d{4}\s+.+?\s{2,}Recibo\s+\dª\s+Parcela)/m)) {
      const pc = /Recibo\s+(\d)ª\s+Parcela/.exec(t), cpf = /CPF:\s*(\d{11})/.exec(t), liq = /TOTAL L[ÍI]QUIDO\s+([\d.]+,\d{2})/.exec(t), nm = /Matr[íi]cula:\s*Nome:.*\n\s*(\d+)\s+(.+?)\s{2,}/.exec(t);
      if (!(pc && cpf && liq) || vistos.has(cpf[1])) continue;
      vistos.add(cpf[1]);
      const emp = /^\s*\d{4}\s+(.+?)\s{2,}Recibo/m.exec(t);
      out.push({ parcela: +pc[1], empresa_pdf: emp ? emp[1].trim() : "", matricula: nm ? nm[1] : "", nome: nm ? nm[2].trim() : "", cpf: cpf[1], liquido: num(liq[1]) });
    }
  }
  return out;
}

// ---------- recibo mensal ----------
const MESES = ["JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"], VAL = "(\\d{1,3}(?:\\.\\d{3})*,\\d{2})";
function bloco(b) {
  const cnpj = /CNPJ:\s*([\d./-]+)/.exec(b), comp = /^\s*CNPJ:.*?\s([A-ZÇÃ]+)\/(\d{4})\s*$/m.exec(b), linhas = b.split("\n");
  const i = linhas.findIndex(l => l.includes("Matr") && l.includes("Nome"));
  if (i < 0 || i + 1 >= linhas.length) return null;
  const m = /^\s*(\d+)\s+(.+?)\s+\d{6}\b/.exec(linhas[i + 1]); if (!m) return null;
  const nome = m[2].replace(/>>>.*?<<</g, ""), cpf = /CPF:\s*(\d{11})/.exec(b), pos = /Total\s+Vencimentos/.exec(b);
  let resto = ""; if (pos) { const ini = pos.index + pos[0].length, f = b.indexOf("Cargo:", ini); if (f >= 0) resto = b.slice(ini, f); }
  const vals = resto.match(new RegExp(VAL, "g")) || [], liq = new RegExp("TOTAL\\s+L[ÍI]QUIDO\\s+" + VAL).exec(b);
  if (vals.length < 2 || !liq) return null;
  let ajuda = 0; linhas.forEach(l => { if (/AJUDA\s+(DE\s+)?CUSTO/i.test(l)) { const v = l.match(new RegExp(VAL, "g")); if (v) ajuda += num(v[v.length - 1]); } });
  const mes = comp && MESES.includes(comp[1]) ? [+comp[2], MESES.indexOf(comp[1]) + 1] : null;
  return { matricula: m[1], nome: nome.replace(/\s+/g, " ").trim(), cpf: cpf ? cpf[1] : "", cnpj: cnpj ? cnpj[1] : "", competencia: mes, vencimentos: num(vals[0]), descontos: num(vals[1]), liquido: num(liq[1]), ajuda_custo: ajuda };
}
export function lerMensal(paginas) {
  const por = new Map();
  for (const texto of paginas) for (const b of texto.split(/^(?=\s*\d{4}\s+.*Recibo\s+de\s+Pagamento)/m)) {
    if (!/Recibo\s+de\s+Pagamento/.test(b)) continue;
    const r = bloco(b); if (!r) continue;
    const k = r.cpf || r.matricula;
    if (!por.has(k) || r.vencimentos > por.get(k).vencimentos) por.set(k, r);
  }
  return [...por.values()];
}

// ---------- ligar o recibo ao funcionário: 1º CPF, 2º nome igual (sem acento), 3º matrícula + nome parecido ----------
export const norm = n => String(n ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().split(/\s+/).filter(Boolean).join(" ");
function semelhanca(a, b) {   // aproxima o SequenceMatcher.ratio() do Python (dice sobre pares de letras)
  if (a === b) return 1; if (a.length < 2 || b.length < 2) return 0;
  const par = s => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const p = s.slice(i, i + 2); m.set(p, (m.get(p) || 0) + 1); } return m; };
  const A = par(a), B = par(b); let ig = 0; A.forEach((v, k) => { ig += Math.min(v, B.get(k) || 0); });
  return 2 * ig / (a.length + b.length - 2);
}
export function casar(recibos, funcs) {
  const dig = s => String(s || "").replace(/\D/g, ""), porCpf = {}, porNome = {};
  funcs.forEach(f => { const d = dig(f.cpf); if (d) (porCpf[d] ||= []).push(f); (porNome[norm(f.nome)] ||= []).push(f); });
  return recibos.map(r => {
    let f = null, como = "";
    if (porCpf[r.cpf]?.length === 1) { f = porCpf[r.cpf][0]; como = "CPF"; }
    else if (porNome[norm(r.nome)]?.length === 1) { f = porNome[norm(r.nome)][0]; como = "nome"; }
    else { const x = funcs.find(x => String(x.matricula) === String(r.matricula) && semelhanca(norm(x.nome), norm(r.nome)) >= 0.8); if (x) { f = x; como = "matrícula + nome parecido"; } }
    return { ...r, func: f, como };
  });
}

// ---------- verbas (rubricas) de cada recibo mensal, para a conferência com a folha ----------
export function lerRubricas(paginas) {
  const por = new Map(), re = new RegExp("^\\s*(\\d{4})\\s+(.+?)\\s{2,}(?:([\\d.,]+)\\s+)?⟦([VD])⟧" + VAL);
  for (const texto of paginas) for (const b of texto.split(/^(?=\s*\d{4}\s+.*Recibo\s+de\s+Pagamento)/m)) {
    if (!/Recibo\s+de\s+Pagamento/.test(b)) continue;
    const linhas = b.split("\n"), i = linhas.findIndex(l => l.includes("Matr") && l.includes("Nome")), m = i >= 0 && linhas[i + 1] ? /^\s*(\d+)\s+(.+?)\s+\d{6}\b/.exec(linhas[i + 1]) : null, cpf = /CPF:\s*(\d{11})/.exec(b);
    if (!m) continue;
    const comp = /^\s*CNPJ:.*?\s([A-ZÇÃ]+)\/(\d{4})\s*$/m.exec(b), k = (cpf && cpf[1]) || m[1];
    const x = por.get(k) || { matricula: m[1], nome: m[2].replace(/>>>.*?<<</g, "").replace(/\s+/g, " ").trim(), cpf: cpf ? cpf[1] : "", competencia: comp && MESES.includes(comp[1]) ? [+comp[2], MESES.indexOf(comp[1]) + 1] : null, itens: [], salario_base: null, vencimentos: 0, descontos: 0, liquido: 0, _vistos: new Set() };
    linhas.forEach(l => { const r = re.exec(l); if (!r) return; const it = { cod: r[1], desc: r[2].trim(), ref: r[3] != null ? num(r[3]) : null, tipo: r[4], valor: num(r[5]) }, ch = [it.cod, it.desc, it.tipo, it.valor, it.ref].join("|"); if (!x._vistos.has(ch)) { x._vistos.add(ch); x.itens.push(it); } });
    const sb = new RegExp("Sal[áa]rio\\s+Base[^\\n]*\\n\\s*" + VAL).exec(b); if (sb && x.salario_base == null) x.salario_base = num(sb[1]);
    const t = bloco(b); if (t && t.vencimentos > x.vencimentos) { x.vencimentos = t.vencimentos; x.descontos = t.descontos; x.liquido = t.liquido; }
    por.set(k, x);
  }
  return [...por.values()].map(({ _vistos, ...r }) => r);
}
