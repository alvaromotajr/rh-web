import { h } from "../util.js";
import * as fb from "../fb.js";
import * as R from "../regras.js";
import { carrega } from "../painel.js";

const MODELOS = [["A", "Executivo"], ["B", "Central de alertas"], ["C", "Pessoas e números"]];
const lerModelo = () => { try { const m = localStorage.getItem("rh_dash_modelo"); return MODELOS.some(x => x[0] === m) ? m : "B"; } catch { return "B"; } };
const gravaModelo = m => { try { localStorage.setItem("rh_dash_modelo", m); } catch { /* sem armazenamento */ } };
const brC = s => R.brData(s).slice(0, 5);
const fmtBRL = n => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const hm = m => (m < 0 ? "-" : "+") + String(Math.floor(Math.abs(m) / 60)).padStart(2, "0") + ":" + String(Math.abs(m) % 60).padStart(2, "0");

const kpi = (t, n, sub, cor, link) => h(link ? "a" : "div", { class: "dsh-kpi", href: link }, h("div", { class: "t" }, t), h("div", { class: "n" }, n), sub && h("div", { class: "s", style: cor ? `color:${cor}` : "" }, sub));
const caixa = (t, ...kids) => h("div", { class: "dsh-caixa" }, h("b", {}, t), ...kids);
const barra = (nome, v, max) => h("div", { class: "dsh-barra" }, h("div", { class: "l" }, h("span", {}, nome), h("b", {}, v)), h("div", { class: "tr" }, h("i", { style: `width:${max ? Math.max(3, Math.round(v / max * 100)) : 0}%` })));
const svg = html => { const d = h("div"); d.innerHTML = html; return d; };   // só recebe números nossos, nunca texto digitado

function barrasMeses(D) {
  const max = Math.max(1, ...D.meses.flatMap(m => [m.adm, m.desl])), H = 120, y = v => 140 - Math.round(v / max * H);
  let s = `<svg viewBox="0 0 520 170" role="img" aria-label="Admissões e desligamentos nos últimos 6 meses" style="width:100%;max-width:560px;height:auto"><line x1="20" y1="140" x2="510" y2="140" stroke="#E5E9F0"/>`;
  D.meses.forEach((m, i) => { const x = 40 + i * 80; s += `<rect x="${x}" y="${y(m.adm)}" width="22" height="${140 - y(m.adm)}" rx="3" fill="#123562"/><rect x="${x + 26}" y="${y(m.desl)}" width="22" height="${140 - y(m.desl)}" rx="3" fill="#E0A100"/><text x="${x + 24}" y="160" text-anchor="middle" font-size="12" fill="#475569">${m.rot}</text><text x="${x + 11}" y="${y(m.adm) - 4}" text-anchor="middle" font-size="11" fill="#0F172A">${m.adm}</text><text x="${x + 37}" y="${y(m.desl) - 4}" text-anchor="middle" font-size="11" fill="#0F172A">${m.desl}</text>`; });
  return svg(s + "</svg>");
}
function rosca(lista) {
  const tot = lista.reduce((s, x) => s + x[1], 0) || 1, cores = ["#123562", "#E0A100", "#067647", "#7C3AED", "#0E7490", "#94A3B8"];
  let ac = 0, s = `<svg viewBox="0 0 42 42" role="img" aria-label="Funcionários por unidade" style="width:150px;height:150px"><circle cx="21" cy="21" r="15.9" fill="none" stroke="#EEF1F6" stroke-width="6"/>`;
  lista.slice(0, 6).forEach(([, n], i) => { const p = n / tot * 100; s += `<circle cx="21" cy="21" r="15.9" fill="none" stroke="${cores[i]}" stroke-width="6" stroke-dasharray="${p} ${100 - p}" stroke-dashoffset="${-ac}" transform="rotate(-90 21 21)"/>`; ac += p; });
  s += `<text x="21" y="23" text-anchor="middle" font-size="7" font-weight="700" fill="#0F172A">${tot}</text></svg>`;
  return h("div", { class: "dsh-rosca" }, svg(s), h("div", { class: "leg" }, lista.slice(0, 6).map(([k, n], i) => h("span", {}, h("i", { style: `background:${cores[i]}` }), `${k} · ${n}`))));
}
const alertaLinha = a => h("a", { class: "dsh-al " + a.nivel, href: a.link }, h("b", {}, a.nome), h("span", {}, a.texto));
const colAlertas = (t, cls, itens, vazio) => h("div", { class: "dsh-caixa topo " + cls }, h("div", { class: "cab" }, h("b", {}, t), h("span", { class: "pil" }, itens.length)), itens.length ? itens.map(alertaLinha) : h("p", { class: "mudo" }, vazio));

function modeloA(D) {
  const urg = D.alertas.length;
  return h("div", { class: "dsh" },
    h("div", { class: "dsh-kpis" }, kpi("Funcionários ativos", D.total, `${D.admMes} admitidos / ${D.deslMes} desligados no mês`, null, "#/funcionarios"),
      D.emFerias && kpi("Em férias hoje", D.emFerias.length, `${D.saem30} saem nos próximos 30 dias`, null, "#/ferias"),
      D.afastados && kpi("Afastados / atestados", D.afastados.length, `${D.voltam7} voltam em até 7 dias`, null, "#/atestados"),
      kpi("Rotatividade (12 meses)", D.turnover.toLocaleString("pt-BR") + "%", "desligados ÷ efetivo médio")),
    h("div", { class: "dsh-linha" }, h("div", { style: "flex:2 1 420px;min-width:0" }, caixa("Admissões e desligamentos (6 meses)", barrasMeses(D), h("div", { class: "dsh-leg" }, h("span", {}, h("i", { style: "background:#123562" }), "Admissões"), h("span", {}, h("i", { style: "background:#E0A100" }), "Desligamentos")))),
      h("div", { style: "flex:1 1 280px;min-width:0" }, caixa("Funcionários por empresa", D.porEmpresa.map(([k, n]) => barra(k, n, D.porEmpresa[0][1]))))),
    caixa("Precisa de atenção", D.alertas.length ? h("div", { class: "dsh-3" }, D.alertas.slice(0, 6).map(alertaLinha)) : h("p", { class: "mudo" }, "Nada pendente. 🎉")),
    caixa("Aniversariantes do mês", D.anivMes.length ? h("div", { class: "tabela-rolagem" }, h("table", {}, h("tbody", {}, D.anivMes.map(f => h("tr", {}, h("td", {}, f.data_nasc.slice(8) + "/" + f.data_nasc.slice(5, 7)), h("td", {}, f.nome), h("td", {}, f.unidade || ""), h("td", {}, f.empresa || "")))))) : h("p", { class: "mudo" }, "Nenhum aniversariante neste mês.")));
}

function modeloB(D, ctx) {
  const urg = D.alertas.filter(a => a.nivel === "urg"), prox = D.alertas.filter(a => a.nivel !== "urg");
  const fest = [...D.aniv.slice(0, 4).map(a => ({ nivel: "ok", nome: a.nome, texto: `Aniversário em ${brC(a.alvo)}`, link: "#/funcionarios" })), ...D.casaAniv.slice(0, 3).map(a => ({ nivel: "ok", nome: a.nome, texto: `${a.anos} ano(s) de empresa em ${brC(a.alvo)}`, link: "#/funcionarios" }))];
  const atalhos = [["atestados", "Lançar atestado", "atestados"], ["ferias", "Programar férias", "ferias"], ["folha", "Folha do mês", "folha"], ["conferencia", "Conferir com o contador", "folha"], ["he", "Horas extras", "he"], ["funcionarios", "Funcionários", "lista"]].filter(a => ctx.pode(a[2]));
  const mesesTl = [0, 1, 2].map(i => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + i); return R.MESES[d.getMonth()]; });
  const ini = D.hoje, tot = 90, pos = d => Math.max(0, Math.min(100, R.diffDias(d, ini) / tot * 100));
  return h("div", { class: "dsh" },
    h("div", { class: "dsh-hero" }, h("div", {}, h("div", { class: "d" }, new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })), h("div", { class: "o" }, "Olá, " + ctx.eu.nome.split(" ")[0]), h("div", { class: "d" }, D.alertas.length ? `Você tem ${D.alertas.length} item(ns) para acompanhar.` : "Tudo em dia por aqui.")),
      h("div", { class: "nums" }, [[D.total, "ativos"], D.emFerias && [D.emFerias.length, "em férias"], D.afastados && [D.afastados.length, "afastados"], D.exp && [D.exp.length, "experiências a vencer"]].filter(Boolean).map(([n, t]) => h("div", {}, h("b", {}, n), h("span", {}, t))))),
    h("div", { class: "dsh-3c" }, colAlertas("Urgente", "verm", urg, "Nada urgente."), colAlertas("Próximos dias", "amar", prox, "Nada nos próximos dias."), colAlertas("Para comemorar", "verde", fest, "Sem datas especiais em 30 dias.")),
    h("div", { class: "dsh-linha" }, h("div", { style: "flex:2 1 460px;min-width:0" }, D.linhaFerias ? caixa("Férias nos próximos 3 meses",
        h("div", { class: "dsh-tl" }, h("div", { class: "mm" }, h("span"), h("div", { class: "tres" }, mesesTl.map(m => h("span", {}, m)))),
          D.linhaFerias.length ? D.linhaFerias.map(r => h("div", { class: "lin" }, h("span", { class: "nm" }, r.nome.split(" ").slice(0, 2).join(" ")), h("div", { class: "pista" }, h("i", { title: `${R.brData(r.saida)} a ${R.brData(r.retorno)}`, style: `left:${pos(r.saida)}%;width:${Math.max(2, pos(r.retorno) - pos(r.saida))}%` })))) : h("p", { class: "mudo" }, "Nenhuma férias programada."))) : caixa("Por unidade", D.porUnidade.map(([k, n]) => barra(k, n, D.porUnidade[0][1])))),
      h("div", { style: "flex:1 1 300px;min-width:0" }, caixa("Atalhos", h("div", { class: "dsh-atalhos" }, atalhos.map(([id, t]) => h("a", { href: "#/" + id }, t)))))));
}

function modeloC(D) {
  const maxCasa = Math.max(1, ...D.casa.map(x => x[1]));
  const agenda = [...(D.exp || []).map(x => [x.d, `Fim de experiência: ${x.nome}`]), ...D.aniv.slice(0, 5).map(a => [a.alvo, `Aniversário: ${a.nome}`]), ...(D.venc || []).filter(v => v.n >= 0).map(v => [v.limite, `Vencimento de férias: ${v.nome}`]), ...(D.afastados || []).filter(x => x.ate).map(x => [R.addDias(x.ate, 1), `Retorno: ${x.nome}`]), ...(D.linhaFerias || []).filter(r => r.saida >= D.hoje).map(r => [r.saida, `Início de férias: ${r.nome}`])].sort((a, b) => a[0].localeCompare(b[0])).slice(0, 7);
  return h("div", { class: "dsh" },
    h("div", { class: "dsh-3c" }, D.massa != null ? kpi("Salários base (ativos)", fmtBRL(D.massa), "soma dos salários cadastrados") : kpi("Funcionários ativos", D.total, `${D.porEmpresa.length} empresa(s)`),
      D.banco ? kpi("Banco de horas (saldo total)", hm(D.banco.saldo), `${D.banco.altos} pessoa(s) com saldo acima de 40 h`, null, "#/banco") : kpi("Admissões no mês", D.admMes, `${D.deslMes} desligamento(s)`),
      D.afastados ? kpi("Afastados hoje", D.afastados.length, `${D.emFerias ? D.emFerias.length + " em férias" : ""}`, null, "#/atestados") : kpi("Rotatividade (12 meses)", D.turnover.toLocaleString("pt-BR") + "%")),
    h("div", { class: "dsh-3c" }, caixa("Por unidade", rosca(D.porUnidade)), caixa("Tempo de casa", D.casa.map(([k, n]) => barra(k, n, maxCasa))), caixa("Agenda do RH", agenda.length ? agenda.map(([d, t]) => h("div", { class: "dsh-ag" }, h("b", {}, brC(d)), h("span", {}, t))) : h("p", { class: "mudo" }, "Nada agendado."))),
    caixa("Admissões e desligamentos (6 meses)", barrasMeses(D), h("div", { class: "dsh-leg" }, h("span", {}, h("i", { style: "background:#123562" }), "Admissões"), h("span", {}, h("i", { style: "background:#E0A100" }), "Desligamentos"))));
}

export async function render(el, ctx) {
  const topo = h("div", { class: "dsh-topo" }, h("h2", { style: "margin:0" }, "Início"));
  el.append(topo);
  if (!ctx.pode("lista")) { el.append(h("div", { class: "caixa" }, "Bem-vindo(a), " + ctx.eu.nome + ".")); return; }
  const corpo = h("div", {}, h("p", { class: "mudo" }, "Carregando painel…")); el.append(corpo);
  let D; try { D = await carrega(ctx); } catch (e) { corpo.replaceChildren(h("div", { class: "caixa erro" }, "Não consegui montar o painel: " + ctx.msgErro(e))); return; }
  let atual = lerModelo();
  const seletor = h("div", { class: "dsh-sel", role: "group", "aria-label": "Modelo do painel" });
  const desenha = () => {
    seletor.replaceChildren(...MODELOS.map(([k, t]) => h("button", { class: k === atual ? "on" : "", onclick: () => { atual = k; gravaModelo(k); desenha(); } }, t)));
    corpo.replaceChildren((atual === "A" ? modeloA : atual === "B" ? modeloB : modeloC)(D, ctx));
  };
  topo.append(h("div", { class: "dsh-modelo" }, h("span", { class: "mudo" }, "Modelo do painel:"), seletor));
  desenha();
}
