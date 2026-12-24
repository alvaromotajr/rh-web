// Lê a planilha de fechamento de horas das unidades (uma aba por funcionário) e devolve os lançamentos de horas extras.
// Recebe a biblioteca XLSX (SheetJS) já carregada, para poder ser testado fora do navegador.
const SECOES = [["HORA EXTRA 50%", 0, "3 - HORA EXTRA 50%"], ["HORA EXTRA 100%", 7, "4 - HORA EXTRA 100%"],
  ["ADICIONAL NOTURNO", 0, "1 - ADICIONAL NOTURNO"], ["HORA EXTRA NOTURNA", 7, "2 - HORA EXTRA NOTURNA"]];   // coluna começa em 0 (A=0, H=7)
const PARTICULAS = new Set(["DA", "DE", "DO", "DAS", "DOS", "E"]);
const p2 = n => String(n).padStart(2, "0");

export function normaliza(nome) {
  return String(nome ?? "").replace(/\(.*$/, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().split(/\s+/).filter(Boolean).join(" ");
}
const tokens = n => new Set(normaliza(n).split(" ").filter(t => t && !PARTICULAS.has(t)));
const subconj = (a, b) => [...a].every(x => b.has(x));

// id do funcionário que corresponde ao nome da aba, ou null (não achou ou ficou em dúvida)
export function casar(nomePlanilha, funcs) {
  const n = normaliza(nomePlanilha);
  const exatos = funcs.filter(f => normaliza(f.nome) === n);
  if (exatos.length === 1) return exatos[0].id;
  const t = tokens(nomePlanilha);
  if (!t.size) return null;
  const cand = funcs.filter(f => { const tf = tokens(f.nome); return subconj(t, tf) || (tf.size && subconj(tf, t)); });
  return cand.length === 1 ? cand[0].id : null;
}

export function ler(XLSX, buffer) {
  const wb = XLSX.read(buffer, { type: "array", cellNF: true });
  const desloc = wb.Workbook?.WBProps?.date1904 ? 1462 : 0;   // planilhas do Excel para Mac usam outro calendário base
  const out = [];
  for (const nomeAba of wb.SheetNames) {
    const ws = wb.Sheets[nomeAba];
    if (!ws["!ref"]) continue;
    const ref = XLSX.utils.decode_range(ws["!ref"]);
    const cel = (r, c) => ws[XLSX.utils.encode_cell({ r: r - 1, c })];       // r em base 1, c em base 0
    const val = (r, c) => cel(r, c)?.v;
    const ehData = c => c && c.t === "n" && c.v >= 1 && XLSX.SSF.is_date(c.z || "General");
    const dataDe = c => {
      if (!c) return null;
      if (ehData(c)) { const d = new Date(Math.round((c.v + desloc - 25569) * 86400000)); return d.toISOString().slice(0, 10); }
      if (c.t === "s") { const m = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s*$/.exec(c.v); if (m) { const a = m[3].length === 4 ? +m[3] : 2000 + +m[3]; return `${a}-${p2(m[2])}-${p2(m[1])}`; } }
      return null;
    };
    const frac = c => (c && c.t === "n" && c.v < 1) ? Math.round(c.v * 1440) : (c && c.t === "n" && c.v >= 1 && XLSX.SSF.is_date(c.z || "") ? Math.round((c.v % 1) * 1440) : null);
    const horaDe = c => { const m = frac(c); return m == null ? "" : `${p2(Math.floor(m / 60) % 24)}:${p2(m % 60)}`; };
    const minutosDe = (q, ent, sai) => {
      if (q && q.t === "n") {
        if (q.v < 1 || /\[h/i.test(q.z || "")) return Math.round(q.v * 1440);
        return Math.trunc(q.v);
      }
      const e = frac(ent), s = frac(sai);
      if (e != null && s != null) { const m = s - e; return m < 0 ? m + 1440 : m; }
      return 0;
    };
    const nome = val(2, 1);
    if (!String(nome ?? "").trim() || !String(val(2, 0) ?? "").trim().toUpperCase().startsWith("FUNCION")) continue;   // aba modelo ou outra coisa
    const ultima = ref.e.r + 1;
    for (const [rotulo, col, tipo] of SECOES) {
      let linha = null;
      for (let r = 1; r <= ultima; r++) if (normaliza(val(r, col)) === rotulo) { linha = r; break; }
      if (!linha) continue;
      for (let r = linha + 2; r <= Math.min(ultima, linha + 45); r++) {
        if (normaliza(val(r, col)).startsWith("TOTAL")) break;
        const d = dataDe(cel(r, col));
        if (!d) continue;
        const ent = cel(r, col + 1), sai = cel(r, col + 2);
        const m = minutosDe(cel(r, col + 5), ent, sai);
        if (m <= 0) continue;
        out.push({ aba: nomeAba, nome: String(nome).trim(), tipo, data: d, entrada: horaDe(ent), saida: horaDe(sai), justificativa: String(val(r, col + 3) ?? "").trim(), minutos: m });
      }
    }
  }
  return out;
}
