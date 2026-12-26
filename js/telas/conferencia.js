import { h, aviso, pinta, moeda } from "../util.js";
import * as P from "../pagamento.js";
import * as PR from "../pdfrec.js";
import * as C from "../conferencia.js";
import { carregaD, empresasDe } from "../basepag.js";
import { seletorCompetencia, estado } from "../ui.js";
import { tabelaExcel, baixar } from "../excel.js";

export async function render(el, ctx) {
  el.append(h("h2", {}, "Conferir com o contador"));
  if (!ctx.verSalario) { el.append(h("div", { class: "caixa erro" }, "Esta tela mostra valores. Peça ao administrador a permissão “pode ver salário”.")); return; }
  const arq = h("input", { type: "file", accept: "application/pdf", multiple: true }), saida = h("div"), so = h("input", { type: "checkbox", checked: true });
  let ultimo = null;
  const analisa = async () => {
    if (!arq.files.length) return pinta(saida, null);
    pinta(saida, h("p", { class: "mudo" }, "Lendo os PDFs e calculando a folha…"));
    try {
      const lib = await PR.carregaPdf(), recs = [];
      for (const f of arq.files) recs.push(...PR.lerRubricas(await PR.textoPaginas(lib, await f.arrayBuffer(), { marca: true })));
      if (!recs.length) return pinta(saida, h("div", { class: "caixa aviso-amarelo" }, "Não encontrei recibos nesses PDFs (eles precisam ter texto, não ser foto)."));
      const D = await carregaD(ctx, estado.ano, estado.mes), linhas = empresasDe(D).flatMap(e => P.calcularFolha(D, estado.ano, estado.mes, e).map(l => ({ ...l, _emp: e })));
      ultimo = C.conferir(PR.casar(recs, D.fs), linhas);
      const meses = [...new Set(recs.filter(r => r.competencia).map(r => `${String(r.competencia[1]).padStart(2, "0")}/${r.competencia[0]}`))], aqui = `${String(estado.mes).padStart(2, "0")}/${estado.ano}`;
      ultimo.aviso = meses.length && !(meses.length === 1 && meses[0] === aqui) ? `Os PDFs são de ${meses.join(", ")}, mas a competência escolhida é ${aqui}. Escolha a competência certa e leia de novo.` : null;
      desenha();
    } catch (e) { pinta(saida, h("div", { class: "caixa erro" }, "Não consegui conferir: " + e.message)); }
  };
  const COR = { ok: "#1a7f37", diferente: "#b42318", "só na folha": "#b54708", "só no PDF": "#b54708" };
  function desenha() {
    const R = ultimo, bons = R.pessoas.filter(p => !p.problemas).length, ruins = R.pessoas.filter(p => p.problemas), mostrar = so.checked ? ruins : R.pessoas;
    const baixa = async () => { const l = []; R.pessoas.forEach(p => p.checks.filter(c => c.status !== "ok").forEach(c => l.push({ NOME: p.r.nome, ITEM: c.item, "NA FOLHA": c.folha, "NO RECIBO DO CONTADOR": c.pdf, SITUAÇÃO: c.status })));
      R.semRecibo.forEach(x => l.push({ NOME: x["NOME COMPLETO"], ITEM: "Pessoa", "NA FOLHA": "está na folha", "NO RECIBO DO CONTADOR": "sem recibo", SITUAÇÃO: "só na folha" }));
      R.foraFolha.forEach(x => l.push({ NOME: x.nome, ITEM: "Pessoa", "NA FOLHA": "fora da folha", "NO RECIBO DO CONTADOR": "tem recibo", SITUAÇÃO: "só no PDF" }));
      R.naoAchou.forEach(x => l.push({ NOME: x.nome, ITEM: "Pessoa", "NA FOLHA": "não achei no sistema", "NO RECIBO DO CONTADOR": "tem recibo", SITUAÇÃO: "só no PDF" }));
      if (!l.length) return aviso("Não há divergências para baixar.");
      await baixar(await tabelaExcel(l, "CONFERENCIA"), `Conferencia_${estado.ano}-${String(estado.mes).padStart(2, "0")}.xlsx`); };
    const lista = (t, itens, f) => itens.length > 0 && h("div", { class: "caixa aviso-amarelo" }, h("b", {}, t), h("ul", {}, itens.map(x => h("li", {}, f(x)))));
    pinta(saida, R.aviso && h("div", { class: "caixa erro" }, R.aviso),
      h("div", { class: "barra", style: "flex-wrap:wrap" }, [["Recibos lidos", R.pessoas.length + R.foraFolha.length + R.naoAchou.length], ["Tudo certo", bons], ["Com divergência", ruins.length]].map(([t, v]) => h("div", { class: "caixa", style: "flex:1;min-width:150px" }, h("div", { class: "mudo" }, t), h("b", { style: "font-size:1.3em" }, v)))),
      lista("Na folha, mas SEM recibo no PDF:", R.semRecibo, x => `${x["NOME COMPLETO"]} (${x._emp})`),
      lista("Tem recibo, mas está FORA da folha (desligado, empresa sem folha…):", R.foraFolha, x => x.nome),
      lista("Recibo de pessoa que não achei no sistema:", R.naoAchou, x => `${x.nome} (CPF ${x.cpf})`),
      h("label", {}, so, " Mostrar só quem tem divergência "), h("div", { class: "barra" }, h("button", { class: "btn", onclick: baixa }, "⬇ Baixar divergências em Excel")),
      mostrar.length ? mostrar.map(p => h("details", { class: "caixa", open: p.problemas > 0 && ruins.length <= 6 }, h("summary", {}, h("b", {}, p.r.nome), p.problemas ? `  —  ${p.problemas} divergência(s)` : "  —  tudo certo"),
        h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Item", "Na folha", "No recibo do contador", "Situação"].map(c => h("th", {}, c)))),
          h("tbody", {}, p.checks.map(c => h("tr", {}, h("td", {}, c.item), h("td", {}, c.folha), h("td", {}, c.pdf), h("td", { style: `color:${COR[c.status]};font-weight:600` }, c.status)))))))) : h("p", { class: "mudo" }, "Nenhuma divergência. 🎉"),
      h("p", { class: "mudo" }, "Atenção: diferenças nem sempre são erro. Por exemplo, quem entrou ou saiu no mês tem salário proporcional no recibo. A conferência compara só o que a folha lança: horas, VT, VR, descontos, PLR, adiantamento, férias."));
  }
  so.addEventListener("input", () => ultimo && desenha()); arq.addEventListener("change", analisa);
  el.append(seletorCompetencia(() => { if (arq.files.length) analisa(); }), h("div", { class: "caixa" }, h("p", { class: "mudo" }, "1) Escolha a competência. 2) Envie o PDF de recibos do contador (pode ser mais de um). O sistema compara, pessoa por pessoa, o que você lançou na folha com o que o contador processou."), arq), saida);
}
