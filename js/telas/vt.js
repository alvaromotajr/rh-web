import { h, campo, aviso, confirma, ordena, moeda } from "../util.js";
import * as fb from "../fb.js";
import * as dados from "../dados.js";
import * as R from "../regras.js";
import { seletorCompetencia, escolheFunc, estado } from "../ui.js";

const arred = n => Math.round(n * 100) / 100;

export async function render(el, ctx) {
  const [fs, conf] = await Promise.all([dados.funcionarios(ctx), dados.consulta("ferias", ctx, [["confirmada", "==", 1]]).catch(() => [])]);
  const porId = Object.fromEntries(fs.map(f => [f.id, f])), ativos = fs.filter(dados.ativo);
  const sig = ctx.verSalario ? Object.fromEntries((await fb.lista("sigiloso")).map(s => [s.id, s])) : {};
  let feriados = await fb.lista("feriados_extras").catch(() => []);
  const compAtual = () => R.comp(estado.ano, estado.mes), idVt = (c, fid) => `${c}_${fid}`, area = h("div");

  // ---------- dias úteis ----------
  const ini = h("input", { type: "date" }), fim = h("input", { type: "date" }), diasUt = h("input", { type: "number", min: 0, step: 1, value: 0 }), msg = h("p", { class: "mudo" });
  const calc = () => {
    if (!ini.value || !fim.value || fim.value < ini.value) return aviso("Datas inválidas.", "erro");
    const r = R.diasUteis(ini.value, fim.value, feriados); diasUt.value = r.n;
    msg.textContent = `${r.n} dias úteis no período.` + (r.descontados.length ? ` Feriados descontados: ${r.descontados.map(([d, n]) => `${R.brCurta(d)} (${n})`).join(", ")}.` : " Nenhum feriado em dia útil nesse período.");
  };
  // ---------- gerar ----------
  const gerar = async () => {
    const n = +diasUt.value; if (!(n > 0)) return aviso("Informe os dias úteis.", "erro");
    const c = compAtual(), antes = await dados.consulta("vt", ctx, [["competencia", "==", c]]);
    if (antes.length && !(await confirma("Já existe VT nesta competência. Gerar de novo apaga os ajustes feitos nela. Continuar?", "Gerar de novo"))) return;
    const sem = R.semVtNaComp(estado.ano, estado.mes, conf);
    const alvo = ativos.filter(f => !f.sem_vt && !sem.has(f.id));
    try {
      if (antes.length) await fb.removeVarios("vt", antes.map(x => x.id));
      await fb.lote(alvo.map(f => ({ col: "vt", id: idVt(c, f.id), dados: { competencia: c, func_id: f.id, unidade: f.unidade || "", dias_uteis: n, custo_diario: +f.custo_vt_diario || 0, acrescimo: 0, desconto: 0 } })));
      aviso(`VT de ${R.compBr(c)} gerado para ${alvo.length} funcionário(s) (${n} dias).` + (sem.size ? ` ${sem.size} ficou(aram) de fora por férias confirmadas no mês seguinte.` : "")); lista();
    } catch (e) { aviso("Não gerou: " + ctx.msgErro(e), "erro"); }
  };
  // ---------- incluir quem ficou de fora ----------
  const pessoa = escolheFunc(ativos);
  const incluir = async () => {
    const f = pessoa.valor(), n = +diasUt.value;
    if (!f || !(n > 0)) return aviso("Escolha o funcionário e informe os dias úteis (acima).", "erro");
    const c = compAtual();
    await fb.salva("vt", idVt(c, f.id), { competencia: c, func_id: f.id, unidade: f.unidade || "", dias_uteis: n, custo_diario: +f.custo_vt_diario || 0, acrescimo: 0, desconto: 0 }, false);
    aviso(`${f.nome} incluído(a) no VT (${n} dias).`); pessoa.limpa(); lista();
  };
  // ---------- feriados extras ----------
  const fData = h("input", { type: "date" }), fNome = h("input", { placeholder: "ex.: Aniversário de Guarulhos" }), fLista = h("div");
  const desenhaFer = () => fLista.replaceChildren(feriados.length ? h("ul", {}, ordena(feriados, x => x.data).map(x => h("li", {}, `${R.brData(x.data)} — ${x.nome} `,
    h("button", { class: "link", onclick: async () => { await fb.remove("feriados_extras", x.id); feriados = feriados.filter(y => y.id !== x.id); desenhaFer(); } }, "remover")))) : h("p", { class: "mudo" }, "Nenhum feriado extra cadastrado."));
  desenhaFer();
  const addFer = async () => {
    if (!fData.value || !fNome.value.trim()) return aviso("Informe a data e o nome.", "erro");
    await fb.salva("feriados_extras", fData.value, { data: fData.value, nome: fNome.value.trim() }, false);
    feriados = [...feriados.filter(x => x.data !== fData.value), { id: fData.value, data: fData.value, nome: fNome.value.trim() }]; fData.value = fNome.value = ""; desenhaFer();
  };

  async function lista() {
    const c = compAtual(), sem = R.semVtNaComp(estado.ano, estado.mes, conf);
    let linhas = await dados.consulta("vt", ctx, [["competencia", "==", c]]);
    const velhas = linhas.filter(l => sem.has(l.func_id));           // férias confirmadas depois de gerar: tira do VT
    if (velhas.length) { await fb.removeVarios("vt", velhas.map(l => l.id)); linhas = linhas.filter(l => !sem.has(l.func_id)); aviso(`${velhas.length} pessoa(s) saiu(saíram) do VT: férias confirmadas no mês seguinte.`); }
    linhas = ordena(linhas, l => porId[l.func_id]?.nome || "");
    if (!linhas.length) return area.replaceChildren(h("p", { class: "mudo" }, "VT ainda não gerado nesta competência."));
    const dv = l => (+l.dias_uteis || 0) + (+l.acrescimo || 0) - (+l.desconto || 0);
    const colunas = ["Matrícula", "Nome", ...(ctx.verSalario ? ["Salário", "Desc. 6%"] : []), "Custo diário", "Dias VT", "Acréscimo", "Desconto", "Valor VT"];
    const tab = h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, colunas.map(x => h("th", {}, x)))),
      h("tbody", {}, linhas.map(l => { const f = porId[l.func_id] || {}, s = sig[l.func_id]?.salario;
        return h("tr", {}, h("td", {}, f.matricula), h("td", {}, f.nome), ...(ctx.verSalario ? [h("td", {}, moeda(s)), h("td", {}, +l.custo_diario > 0 ? moeda(arred((s || 0) * 0.06)) : "")] : []),
          h("td", {}, moeda(l.custo_diario)), h("td", {}, dv(l)), h("td", {}, l.acrescimo || 0), h("td", {}, l.desconto || 0), h("td", {}, moeda(arred(dv(l) * (+l.custo_diario || 0))))); }))));
    const selF = h("select", {}, h("option", { value: "" }, "Escolha…"), ...linhas.map(l => h("option", { value: l.id }, porId[l.func_id]?.nome || l.func_id)));
    const acao = h("select", {}, h("option", {}, "Acrescentar VT"), h("option", {}, "Descontar VT")), qtd = h("input", { type: "number", min: 0, step: 1, value: 0 });
    area.replaceChildren(tab, h("h3", { style: "margin-top:20px" }, "Acrescentar ou descontar VT de um funcionário"), h("div", { class: "grade" }, campo("Funcionário", selF), campo("Ação", acao), campo("Quantidade de VTs", qtd)),
      h("div", { class: "barra", style: "margin-top:10px" }, h("button", { class: "btn", onclick: async () => {
        const l = linhas.find(x => x.id === selF.value); if (!l || !(+qtd.value > 0)) return aviso("Escolha o funcionário e a quantidade.", "erro");
        const campoAj = acao.value.startsWith("Acr") ? "acrescimo" : "desconto";
        await fb.salva("vt", l.id, { [campoAj]: (+l[campoAj] || 0) + +qtd.value }); aviso("Ajuste de VT aplicado."); lista(); } }, "Aplicar ajuste")));
  }
  el.append(h("h2", {}, "Vale transporte (VT)"), seletorCompetencia(lista),
    h("div", { class: "caixa" }, h("div", { class: "grade" }, campo("Data de início", ini), campo("Data de término", fim), h("div", { class: "campo" }, h("span", {}, " "), h("button", { class: "btn", onclick: calc }, "Calcular dias")),
      campo("Dias úteis", diasUt)), msg, h("div", { class: "barra" }, h("button", { class: "btn primario", onclick: gerar }, "Gerar VT da competência")),
      h("p", { class: "mudo" }, "Gerar refaz o VT de todos os ativos nesta competência (apaga ajustes anteriores dela). O VT paga o mês seguinte: quem tem férias confirmadas em mais da metade do mês seguinte fica de fora, assim como quem está marcado como “não recebe VT”.")),
    h("details", { class: "caixa" }, h("summary", {}, "Incluir no VT alguém que ficou de fora"), pessoa.el, h("div", { class: "barra", style: "margin-top:10px" }, h("button", { class: "btn", onclick: incluir }, "Incluir no VT desta competência"))),
    h("details", { class: "caixa" }, h("summary", {}, "Feriados extras (municipais, pontos facultativos…)"), fLista, h("div", { class: "grade" }, campo("Data", fData), campo("Nome", fNome), h("div", { class: "campo" }, h("span", {}, " "), h("button", { class: "btn", onclick: addFer }, "Adicionar")))), area);
  lista();
}
