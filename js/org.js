// Organograma por unidade: quem reporta a quem, desenhado em SVG (portado de org.py).
const PALETA = ["#A23B3B", "#2E75B6", "#E07B20", "#948A54", "#E01E1E", "#2E8B57", "#6B4FA0", "#555555"];
const BW = 124, NOME_H = 26, CARGO_H = 15, BOX_H = NOME_H + CARGO_H, GAP = 14, VGAP = 26, IND = 18, EMP_GAP = 6;
const esc = s => String(s ?? "").replace(/[&<>"]/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const f1 = n => n.toFixed(1);

export function validar(linhas) {   // devolve mensagem de erro (ciclo) ou null
  const sup = Object.fromEntries(linhas.map(l => [l.id, l.superior_id]));
  for (const i of Object.keys(sup)) {
    const visto = new Set(); let atual = i;
    while (atual != null && atual in sup) { if (visto.has(atual)) return "Tem uma volta no organograma (A reporta a B e B reporta a A). Corrija a coluna “Reporta a”."; visto.add(atual); atual = sup[atual]; }
  }
  return null;
}
function rotulos(ps) {   // primeiro nome; se repetir na unidade, acrescenta a inicial do último nome
  const prim = {}; ps.forEach(p => (prim[p.nome.split(/\s+/)[0]] ||= []).push(p));
  const out = {};
  Object.entries(prim).forEach(([n, g]) => g.forEach(p => { const partes = p.nome.split(/\s+/); out[p.id] = (g.length === 1 || partes.length < 2) ? n : `${n} ${partes.at(-1)[0]}.`; }));
  return out;
}
// ps: [{id, nome, cargo, turno, superior_id, ordem, empilhar}] -> {svg, larg, alt}
export function desenhar(unidade, ps) {
  if (!ps.length) return { svg: "", larg: 0, alt: 0 };
  const ids = new Set(ps.map(p => p.id)), porId = Object.fromEntries(ps.map(p => [p.id, p]));
  const chave = p => [p.ordem ? p.ordem : 9999, p.nome], filhos = {}, raizes = [];
  [...ps].sort((a, b) => cmp(chave(a)[0], chave(b)[0]) || cmp(a.nome, b.nome)).forEach(p => {
    if (ids.has(p.superior_id) && p.superior_id !== p.id) (filhos[p.superior_id] ||= []).push(p.id); else raizes.push(p.id);
  });
  const turnos = [...new Set(ps.map(p => p.turno).filter(Boolean))].sort(), corT = Object.fromEntries(turnos.map((t, i) => [t, PALETA[i % PALETA.length]])), rot = rotulos(ps), W = {}, H = {};
  const empilha = n => !!porId[n].empilhar;
  const medir = n => {
    const ks = filhos[n] || []; ks.forEach(medir);
    if (!ks.length) { W[n] = BW; H[n] = BOX_H; }
    else if (empilha(n)) { W[n] = Math.max(BW, IND + Math.max(...ks.map(k => W[k]))); H[n] = BOX_H + 10 + ks.reduce((s, k) => s + H[k], 0) + EMP_GAP * (ks.length - 1); }
    else { W[n] = Math.max(BW, ks.reduce((s, k) => s + W[k], 0) + GAP * (ks.length - 1)); H[n] = BOX_H + VGAP + Math.max(...ks.map(k => H[k])); }
  };
  raizes.forEach(medir);
  const pos = {}, linhas = [];
  const colocar = (n, x0, y0) => {
    const ks = filhos[n] || [];
    if (ks.length && empilha(n)) {
      const bx = x0; pos[n] = [bx, y0]; let y = y0 + BOX_H + 10; const vx = bx + IND / 2; let ultimoMeio = y0 + BOX_H;
      ks.forEach(k => { colocar(k, x0 + IND, y); const kx = pos[k][0], meio = y + NOME_H / 2; linhas.push([vx, meio, kx, meio]); ultimoMeio = meio; y += H[k] + EMP_GAP; });
      linhas.push([vx, y0 + BOX_H, vx, ultimoMeio]);
    } else {
      const bx = x0 + (W[n] - BW) / 2; pos[n] = [bx, y0];
      if (ks.length) {
        const total = ks.reduce((s, k) => s + W[k], 0) + GAP * (ks.length - 1); let x = x0 + (W[n] - total) / 2;
        const py = y0 + BOX_H, cy = y0 + BOX_H + VGAP, my = y0 + BOX_H + VGAP / 2, centros = [];
        ks.forEach(k => { colocar(k, x, cy); centros.push(pos[k][0] + BW / 2); x += W[k] + GAP; });
        linhas.push([bx + BW / 2, py, bx + BW / 2, my]);
        if (centros.length > 1) linhas.push([centros[0], my, centros.at(-1), my]);
        centros.forEach(c => linhas.push([c, my, c, cy]));
      }
    }
  };
  const LEG_W = 210, legH = 22 + 15 * Math.max(1, turnos.length), topo = 46; let x = 20 + LEG_W + 30;
  raizes.forEach(r => { colocar(r, x, topo); x += W[r] + GAP * 2; });
  const larg = Math.max(x, 20 + LEG_W + 30 + BW) + 10, alt = Math.max(...raizes.map(r => topo + H[r]), legH + 20) + 20;
  const s = [`<svg xmlns="http://www.w3.org/2000/svg" width="${larg.toFixed(0)}" height="${alt.toFixed(0)}" viewBox="0 0 ${larg.toFixed(0)} ${alt.toFixed(0)}" font-family="Calibri, Arial, sans-serif"><rect width="100%" height="100%" fill="white"/>`,
    `<text x="20" y="26" font-size="15" font-weight="bold" fill="#1F3864">ORGANOGRAMA — ${esc(unidade.toUpperCase())}</text>`,
    `<rect x="20" y="40" width="${LEG_W}" height="${legH}" fill="white" stroke="#000" stroke-width="2"/>`,
    `<text x="${20 + LEG_W / 2}" y="57" font-size="10" font-weight="bold" text-anchor="middle">TABELA DE HORÁRIOS</text>`];
  (turnos.length ? turnos : ["(sem turno)"]).forEach((t, i) => s.push(`<text x="${20 + LEG_W / 2}" y="${73 + 15 * i}" font-size="9.5" font-weight="bold" text-anchor="middle" fill="${corT[t] || "#555"}">${esc(t)}</text>`));
  linhas.forEach(([x1, y1, x2, y2]) => s.push(`<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="#44546A" stroke-width="1.4"/>`));
  Object.entries(pos).forEach(([n, [bx, by]]) => {
    const p = porId[n], cor = corT[p.turno] || "#555555", txt = (p.ordem ? String(p.ordem).padStart(2, "0") + " " : "") + rot[n].toUpperCase();
    s.push(`<g><title>${esc(p.nome)} — ${esc(p.cargo)} — ${esc(p.turno)}</title><rect x="${f1(bx)}" y="${f1(by)}" width="${BW}" height="${NOME_H}" fill="${cor}" stroke="white" stroke-width="2"/>` +
      `<text x="${f1(bx + BW / 2)}" y="${f1(by + NOME_H / 2 + 3.5)}" font-size="9.5" font-weight="bold" text-anchor="middle" fill="white">${esc(txt.slice(0, 20))}</text>` +
      `<rect x="${f1(bx + 4)}" y="${f1(by + NOME_H - 1)}" width="${BW - 8}" height="${CARGO_H}" fill="white" stroke="#1F3864" stroke-width="1.2"/>` +
      `<text x="${f1(bx + BW / 2)}" y="${f1(by + NOME_H + CARGO_H / 2 + 2.5)}" font-size="7.5" font-weight="bold" text-anchor="middle" fill="#1F3864">${esc((p.cargo || "").slice(0, 24).toUpperCase())}</text></g>`);
  });
  s.push("</svg>");
  return { svg: s.join(""), larg, alt };
}
export const paginaHtml = (svg, titulo) => `<!doctype html><html><head><meta charset='utf-8'><title>${esc(titulo)}</title><style>body{margin:0;background:#fff}@media print{@page{size:landscape;margin:8mm}}</style></head><body>${svg}</body></html>`;
