// Conferência da folha (o que foi lançado) com o recibo do contador (o que ele processou). Regras puras.
const sa = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
const dinheiro = x => (x == null || x === "" ? 0 : Number(x) || 0);
const horasDec = hhmm => { const m = /^(\d+):(\d{2})$/.exec(String(hhmm || "")); return m ? +m[1] + +m[2] / 60 : 0; };
const fmtH = h => (h ? h.toFixed(2).replace(".", ",") + " h" : "—");
const fmtM = v => (v ? Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "—");

// regra: nome do item, regex da verba no recibo, tipo (V/D), coluna da folha, forma de comparar
const REGRAS = [
  { item: "Salário base", salario: true },
  { item: "Hora extra 50%", re: /^HORA EXTRA 50/, tipo: "V", col: "H.E 50%", modo: "horas" },
  { item: "Hora extra 100%", re: /^HORA EXTRA 100/, tipo: "V", col: "H.E 100%", modo: "horas" },
  { item: "Adicional noturno", re: /^ADIC\.? ?NOTURNO/, tipo: "V", col: "AD NOT", modo: "horas" },
  { item: "Hora extra noturna", re: /^HORA EXTRA NOTURNA/, tipo: "V", col: "HE NOT", modo: "existe" },
  { item: "PLR", re: /PARTICIPACAO.*(LUCROS|PLR)|^PLR/, tipo: "V", col: "PLR", modo: "valor" },
  { item: "Vale transporte (pagamento)", re: /^VALE TRANSPORTE PGTO/, tipo: "V", col: "VT", modo: "valor" },
  { item: "Desconto de VT (6%)", re: /^DESC\.? ?V\.? ?TRANSPORTE/, tipo: "D", col: "DESC VT", modo: "existe" },
  { item: "Vale refeição", re: /^VALE REFEICAO/, tipo: "V", col: "VR", modo: "valor" },
  { item: "Desconto de alimentação", re: /^VALE ALIMENTACAO/, tipo: "D", col: "DESC ALIM.", modo: "valor" },
  { item: "Assistência médica", re: /^ASSISTENCIA MEDICA/, tipo: "D", col: "MÉDICA", modo: "valor" },
  { item: "Coparticipação", re: /COPARTICIPA/, tipo: "D", col: "DESC COOP.", modo: "valor" },
  { item: "Adiantamento", re: /^ADIANTAMENTO/, tipo: "D", col: "ADIANT", modo: "valor" },
  { item: "Cesta básica", re: /^CESTA BAS/, tipo: "V", col: "C. B.", modo: "cesta" },
  { item: "Férias", re: /^FERIAS\b/, tipo: "V", col: "FÉRIAS", modo: "existe" },
];
export const ITENS = REGRAS.map(r => r.item);

export function conferirPessoa(r, linha) {
  const ach = re => r.itens.filter(i => re.test(sa(i.desc)));
  return REGRAS.map(g => {
    if (g.salario) { const f = dinheiro(linha["SALÁRIO"]), p = r.salario_base; if (p == null) return null;
      return { item: g.item, folha: fmtM(f), pdf: fmtM(p), status: Math.abs(f - p) < 0.01 ? "ok" : "diferente" }; }
    const ps = ach(g.re).filter(i => i.tipo === g.tipo), valorPdf = ps.reduce((s, i) => s + i.valor, 0), horasPdf = ps.reduce((s, i) => s + (i.ref || 0), 0), tem = ps.length > 0;
    if (g.modo === "horas") { const f = horasDec(linha[g.col]); if (!f && !tem) return null;
      return { item: g.item, folha: fmtH(f), pdf: tem ? fmtH(horasPdf) : "—", status: !tem ? "só na folha" : !f ? "só no PDF" : Math.abs(f - horasPdf) <= 0.02 ? "ok" : "diferente" }; }
    if (g.modo === "valor") { const f = dinheiro(linha[g.col]); if (!f && !tem) return null;
      return { item: g.item, folha: fmtM(f), pdf: tem ? fmtM(valorPdf) : "—", status: !tem ? "só na folha" : !f ? "só no PDF" : Math.abs(f - valorPdf) < 0.015 ? "ok" : "diferente" }; }
    if (g.modo === "cesta") { const f = String(linha[g.col] || "").startsWith("1"); if (!f && !tem) return null;
      return { item: g.item, folha: f ? "paga (1 - SIM)" : "não paga (0 - NÃO)", pdf: tem ? fmtM(valorPdf) : "—", status: f === tem ? "ok" : f ? "só na folha" : "só no PDF" }; }
    const f = String(linha[g.col] || "").trim() !== "" && linha[g.col] !== 0;   // "existe"
    if (!f && !tem) return null;
    return { item: g.item, folha: f ? String(linha[g.col]) : "—", pdf: tem ? (valorPdf ? fmtM(valorPdf) : "sim") : "—", status: f === tem ? "ok" : f ? "só na folha" : "só no PDF" };
  }).filter(Boolean);
}

// recibos: já ligados aos funcionários (campo func); linhas: linhas da folha de todas as empresas, cada uma com _emp (empresa)
export function conferir(recibos, linhas) {
  const porId = Object.fromEntries(linhas.map(l => [l._id, l])), vistos = new Set(), pessoas = [], foraFolha = [], naoAchou = [];
  recibos.forEach(r => {
    if (!r.func) return naoAchou.push(r);
    const l = porId[r.func.id]; vistos.add(r.func.id);
    if (!l) return foraFolha.push(r);
    const checks = conferirPessoa(r, l);
    pessoas.push({ r, linha: l, checks, problemas: checks.filter(c => c.status !== "ok").length });
  });
  const empresas = new Set(recibos.filter(r => r.func).map(r => r.func.empresa));
  const semRecibo = linhas.filter(l => empresas.has(l._emp) && !vistos.has(l._id));
  return { pessoas, foraFolha, naoAchou, semRecibo, empresasPdf: [...empresas] };
}
