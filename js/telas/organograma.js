import { pinta, h, campo, aviso, opcoes } from "../util.js";
import * as fb from "../fb.js";
import * as dados from "../dados.js";
import * as O from "../org.js";

const TOPO = "— (topo)";
const baixa = (conteudo, nome, tipo) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo })); a.download = nome; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };

export async function render(el, ctx) {
  el.append(h("h2", {}, "Organograma"));
  const [fs, orgs, cad] = await Promise.all([dados.funcionarios(ctx), dados.consulta("organograma", ctx).catch(() => []), dados.cadastros()]);
  const ativos = fs.filter(dados.ativo), unidades = cad.unidades.map(u => u.nome).filter(u => ativos.some(f => f.unidade === u));
  if (!unidades.length) { el.append(h("p", { class: "mudo" }, "Nenhum funcionário ativo com unidade.")); return; }
  const org = Object.fromEntries(orgs.map(o => [o.func_id, o])), selUni = h("select", {}, opcoes(unidades, unidades[0], null)), area = h("div");
  selUni.addEventListener("change", monta);

  function monta() {
    const unidade = selUni.value, ps = ativos.filter(f => f.unidade === unidade).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    const rot = Object.fromEntries(ps.map(p => [p.id, ps.filter(q => q.nome === p.nome).length > 1 ? `${p.nome} (${p.id})` : p.nome])), idDe = Object.fromEntries(Object.entries(rot).map(([i, r]) => [r, i]));
    const ed = ps.map(p => { const o = org[p.id] || {};
      return { p, ordem: h("input", { type: "number", min: 1, max: 99, step: 1, class: "num", style: "width:70px", value: o.ordem ?? "" }),
        sup: h("select", {}, h("option", { value: "" }, TOPO), ps.filter(q => q.id !== p.id).map(q => h("option", { value: q.id, selected: q.id === o.superior_id }, rot[q.id]))),
        emp: h("input", { type: "checkbox", checked: !!+o.empilhar }) }; });
    const prev = h("div", { style: "overflow:auto;background:#fff;border:1px solid var(--linha);border-radius:12px" }), erro = h("p", { class: "erro-texto" });
    const atual = () => ed.map(e => ({ id: e.p.id, nome: e.p.nome, cargo: e.p.cargo || "", turno: e.p.turno || "", superior_id: e.sup.value || null, ordem: +e.ordem.value || null, empilhar: e.emp.checked }));
    let ultimo = null;
    const desenha = () => { const l = atual(), er = O.validar(l); erro.textContent = er || ""; if (er) { prev.innerHTML = ""; ultimo = null; return; } ultimo = O.desenhar(unidade, l); prev.innerHTML = ultimo.svg; };
    ed.forEach(e => [e.ordem, e.sup, e.emp].forEach(x => x.addEventListener("input", desenha)));
    pinta(area, h("p", { class: "mudo" }, "Em “Reporta a”, escolha o chefe imediato de cada pessoa (deixe “— (topo)” para quem está no alto). “Nº” aparece na caixinha e define a ordem da esquerda para a direita. Marque “Subordinados em coluna” em quem tem a equipe empilhada embaixo. A cor vem do turno."),
      h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Nº", "Nome", "Cargo", "Turno", "Reporta a", "Subordinados em coluna"].map(c => h("th", {}, c)))),
        h("tbody", {}, ed.map(e => h("tr", {}, h("td", {}, e.ordem), h("td", {}, e.p.nome), h("td", {}, e.p.cargo || ""), h("td", {}, e.p.turno || ""), h("td", {}, e.sup), h("td", {}, e.emp)))))),
      erro, h("div", { class: "barra", style: "margin-top:12px" }, h("button", { class: "btn primario", onclick: async () => {
        const l = atual(), er = O.validar(l); if (er) return aviso(er, "erro");
        const ops = [], rem = [];
        l.forEach(x => { if (x.superior_id == null && !x.ordem && !x.empilhar) { if (org[x.id]) rem.push(x.id); } else ops.push({ col: "organograma", id: x.id, dados: { func_id: x.id, superior_id: x.superior_id, ordem: x.ordem, empilhar: x.empilhar ? 1 : 0, unidade } }); });
        try { if (ops.length) await fb.lote(ops); if (rem.length) await fb.removeVarios("organograma", rem);
          l.forEach(x => { if (x.superior_id == null && !x.ordem && !x.empilhar) delete org[x.id]; else org[x.id] = { func_id: x.id, superior_id: x.superior_id, ordem: x.ordem, empilhar: x.empilhar ? 1 : 0 }; });
          aviso(`Organograma de ${unidade} salvo.`); } catch (e) { aviso("Não salvou: " + ctx.msgErro(e), "erro"); } } }, "💾 Salvar organograma")),
      h("h3", {}, "Prévia"), prev,
      h("div", { class: "barra", style: "margin-top:12px" }, h("button", { class: "btn", onclick: () => ultimo && baixa(ultimo.svg, `Organograma_${unidade.replace(/ /g, "_")}.svg`, "image/svg+xml") }, "⬇ Baixar imagem (SVG)"),
        h("button", { class: "btn", onclick: () => ultimo && baixa(O.paginaHtml(ultimo.svg, `Organograma ${unidade}`), `Organograma_${unidade.replace(/ /g, "_")}.html`, "text/html") }, "⬇ Baixar para imprimir (HTML)")),
      h("p", { class: "mudo" }, "O arquivo HTML abre no navegador: é só imprimir ou salvar em PDF."));
    desenha();
  }
  el.append(h("div", { class: "barra" }, campo("Unidade", selUni)), area); monta();
}
