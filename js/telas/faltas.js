import { h, campo, aviso, confirma, ordena, semAcento } from "../util.js";
import * as fb from "../fb.js";
import * as dados from "../dados.js";
import * as R from "../regras.js";
import { seletorCompetencia, escolheFunc, tabelaSel, confirmaAvisos, estado } from "../ui.js";

export async function render(el, ctx) {
  const fs = await dados.funcionarios(ctx);
  const porId = Object.fromEntries(fs.map(f => [f.id, f]));
  const ativos = fs.filter(dados.ativo);
  const area = h("div");
  el.append(h("h2", {}, "Faltas"), seletorCompetencia(lista), area);

  // formulário
  const pessoa = escolheFunc(ativos);
  const data = h("input", { type: "date" });
  const horas = h("input", { placeholder: "HH:MM", inputmode: "numeric", oninput: e => R.maskHora(e.target) });
  const dsr = h("input", { type: "checkbox" });
  const registrar = async () => {
    const f = pessoa.valor(), m = R.parseHHMM(horas.value);
    if (!f) return aviso("Selecione o funcionário.", "erro");
    if (!data.value) return aviso("Informe a data da falta.", "erro");
    if (!m) return aviso("Horas inválidas (use HH:MM).", "erro");
    const d = await dados.daPessoa(f, ctx);
    if (!(await confirmaAvisos(R.paraFalta(d, data.value), "Registrar falta mesmo assim"))) return;
    try {
      const comp = R.compDaData(data.value);
      await fb.adiciona("faltas", { func_id: f.id, unidade: f.unidade || "", data: data.value, minutos: m, dsr: dsr.checked ? 1 : 0, comp });
      aviso(`Falta registrada para ${f.nome}` + (dsr.checked ? " (com desconto de DSR)" : "") + (comp !== R.comp(estado.ano, estado.mes) ? `. Ela vai para a competência ${R.compBr(comp)}.` : "."));
      data.value = ""; horas.value = ""; dsr.checked = false; pessoa.limpa(); lista();
    } catch (e) { aviso("Não registrou: " + ctx.msgErro(e), "erro"); }
  };
  el.insertBefore(h("div", { class: "caixa" }, pessoa.el,
    h("div", { class: "grade", style: "margin-top:12px" }, campo("Data da falta", data), campo("Horas da falta", horas),
      h("label", { class: "check", style: "align-self:end" }, dsr, "Descontar DSR?")),
    h("div", { class: "barra", style: "margin-top:12px" }, h("button", { class: "btn primario", onclick: registrar }, "Registrar falta"))), area);

  async function lista() {
    const c = R.comp(estado.ano, estado.mes), [ini, fim] = R.janela(estado.ano, estado.mes);
    const linhas = await dados.consulta("faltas", ctx, [["comp", "==", c]]);
    const busca = h("input", { type: "search", placeholder: "Filtrar por nome" });
    const ord = h("select", {}, h("option", {}, "Data"), h("option", {}, "Nome"));
    const selUni = h("select", {}, h("option", { value: "" }, "Todas"), ...[...new Set(linhas.map(l => l.unidade).filter(Boolean))].sort().map(u => h("option", {}, u)));
    const corpo = h("div");
    let tab;
    const desenha = () => {
      const q = semAcento(busca.value);
      let l = linhas.filter(x => (!selUni.value || x.unidade === selUni.value) && (!q || semAcento(porId[x.func_id]?.nome).includes(q)));
      l = ord.value === "Nome" ? ordena(l, x => (porId[x.func_id]?.nome || "") + x.data) : ordena(l, x => x.data + (porId[x.func_id]?.nome || ""));
      tab = tabelaSel([{ t: "Matrícula", f: x => porId[x.func_id]?.matricula }, { t: "Nome", f: x => porId[x.func_id]?.nome }, { t: "Unidade", f: x => x.unidade },
        { t: "Data", f: x => R.brData(x.data) }, { t: "Horas", f: x => R.minHHMM(x.minutos) }, { t: "DSR", f: x => x.dsr ? "SIM" : "" }], l,
        { vazio: "Nenhum lançamento nesta competência.", aoMudar: acoes });
      corpo.replaceChildren(h("p", { class: "mudo" }, `${l.length} lançamento(s)`), tab.el);
    };
    const botoes = h("div", { class: "barra" });
    const acoes = () => {
      const m = tab.marcados();
      botoes.replaceChildren(...(m.length ? [
        h("button", { class: "btn perigo", onclick: async () => { if (await confirma(`Excluir ${m.length} lançamento(s)?`, "Excluir")) { await fb.removeVarios("faltas", m.map(x => x.id)); aviso("Excluído(s)."); lista(); } } }, `🗑 Excluir ${m.length}`),
        h("button", { class: "btn", onclick: () => dsrMarca(m, 1) }, "Marcar DSR"), h("button", { class: "btn", onclick: () => dsrMarca(m, 0) }, "Tirar DSR")] : []));
    };
    const dsrMarca = async (m, v) => { for (const x of m) await fb.salva("faltas", x.id, { dsr: v }); aviso(v ? "DSR marcado." : "DSR retirado."); lista(); };
    [busca, ord, selUni].forEach(c => c.addEventListener("input", desenha));
    area.replaceChildren(h("p", { class: "mudo" }, `A folha soma as faltas do período de ${R.brData(ini)} a ${R.brData(fim)} (dia 21 ao dia 20).`),
      h("div", { class: "barra" }, campo("Unidade", selUni), campo("Filtrar por nome", busca), campo("Organizar por", ord)), botoes, corpo);
    desenha();
  }
  lista();
}
