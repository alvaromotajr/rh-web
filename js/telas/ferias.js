import { h, campo, opcoes, aviso, confirma, janela, ordena, semAcento } from "../util.js";
import * as fb from "../fb.js";
import * as dados from "../dados.js";
import * as R from "../regras.js";
import { escolheFunc, confirmaAvisos } from "../ui.js";

const agora = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };

export async function render(el, ctx) {
  const fs = await dados.funcionarios(ctx);
  const porId = Object.fromEntries(fs.map(f => [f.id, f]));
  const elegiveis = fs.filter(f => dados.ativo(f) && !dados.semRegistro(f));
  const area = h("div");

  // ---------- programar ----------
  const periodo = h("input", { placeholder: "2025/2026" }), saida = h("input", { type: "date" });
  const dias = h("input", { type: "number", min: 1, max: 30, step: 1, value: 30 }), obs = h("input");
  const pessoa = escolheFunc(elegiveis, "Funcionário", async f => {
    if (f?.admissao) periodo.value = R.periodoSugerido(f.admissao, (await dados.consulta("ferias", ctx, [["func_id", "==", f.id]])));
  });
  const programar = async () => {
    const f = pessoa.valor();
    if (!f) return aviso("Selecione o funcionário.", "erro");
    if (!saida.value) return aviso("Informe a data de saída.", "erro");
    if (!(+dias.value >= 1)) return aviso("Informe os dias de férias.", "erro");
    const dp = await dados.daPessoa(f, ctx);
    if (!(await confirmaAvisos(R.paraFerias(dp, saida.value, +dias.value, periodo.value), "Programar mesmo assim"))) return;
    try {
      await fb.adiciona("ferias", { func_id: f.id, unidade: f.unidade || "", periodo: periodo.value.trim(), saida: saida.value, retorno: R.addDias(saida.value, +dias.value - 1),
        dias: +dias.value, situacao: obs.value.trim(), confirmada: 0 });
      aviso(`Férias programadas para ${f.nome}: ${R.brData(saida.value)} a ${R.brData(R.addDias(saida.value, +dias.value - 1))}. Falta confirmar.`);
      pessoa.limpa(); saida.value = ""; periodo.value = ""; obs.value = ""; dias.value = 30; lista();
    } catch (e) { aviso("Não programou: " + ctx.msgErro(e), "erro"); }
  };
  const progForm = h("details", { class: "caixa", open: true }, h("summary", {}, "➕ Programar férias"), pessoa.el,
    h("div", { class: "grade", style: "margin-top:12px" }, campo("Período aquisitivo (preenchido sozinho)", periodo), campo("Data de saída", saida), campo("Dias", dias)),
    h("div", { style: "margin-top:12px" }, campo("Observação (opcional)", obs)), h("div", { class: "barra", style: "margin-top:12px" }, h("button", { class: "btn primario", onclick: programar }, "Programar férias")));

  // ---------- janela de uma férias ----------
  function abre(r) {
    const f = porId[r.func_id] || {};
    const cab = h("p", {}, h("b", {}, f.nome || "?"), ` • ${f.unidade || "s/ unidade"} • ${f.cargo || ""}`);
    if (r.confirmada) {
      const botoes = [{ texto: "Fechar" }];
      if (ctx.admin) botoes.push({ texto: "🔓 Liberar para alterar", onclick: async () => {
        await fb.salva("ferias", r.id, { confirmada: 0, confirmada_por: "", confirmada_em: "" }); aviso("Férias liberadas para alteração. Confirme de novo depois de ajustar."); lista(); } });
      return janela("Férias", h("div", {}, cab, h("div", { class: "caixa aviso-amarelo" }, `✅ Férias confirmadas por ${r.confirmada_por} em ${r.confirmada_em}. ` + (ctx.admin ? "Para alterar, libere abaixo." : "Só o administrador libera para alterar.")),
        h("p", {}, `Período aquisitivo ${r.periodo} • saída ${R.brData(r.saida)} • retorno ${R.brData(r.retorno)} • ${r.dias} dia(s)`)), botoes);
    }
    const per = h("input", { value: r.periodo || "" }), sd = h("input", { type: "date", value: r.saida }), di = h("input", { type: "number", min: 1, max: 30, value: r.dias }), ob = h("input", { value: r.situacao || "" });
    const ret = h("p", { class: "mudo" }), atual = () => R.addDias(sd.value, +di.value - 1);
    const mostra = () => ret.textContent = sd.value ? `Retorno (último dia de férias): ${R.brData(atual())}` : ""; [sd, di].forEach(x => x.addEventListener("input", mostra)); mostra();
    const grava = async (confirmar) => {
      if (!sd.value || !(+di.value >= 1)) { aviso("Confira a saída e os dias.", "erro"); return false; }
      const dp = await dados.daPessoa(f, ctx);
      if (!(await confirmaAvisos(R.paraFerias(dp, sd.value, +di.value, per.value, r.id), confirmar ? "Confirmar mesmo assim" : "Salvar mesmo assim"))) return false;
      const reg = { periodo: per.value.trim(), saida: sd.value, retorno: atual(), dias: +di.value, situacao: ob.value.trim() };
      if (confirmar) Object.assign(reg, { confirmada: 1, confirmada_por: ctx.eu.nome, confirmada_em: agora() });
      try { await fb.salva("ferias", r.id, reg); aviso(confirmar ? "Férias confirmadas. Daqui para frente só o administrador libera para alterar." : "Férias atualizadas."); lista(); }
      catch (e) { aviso("Não salvou: " + ctx.msgErro(e), "erro"); return false; }
    };
    janela("Férias", h("div", {}, cab, h("div", { class: "grade" }, campo("Período aquisitivo", per), campo("Data de saída", sd), campo("Dias", di)), ret, campo("Observação", ob)), [
      { texto: "🗑 Excluir", onclick: async () => { if (!(await confirma("Excluir estas férias?", "Excluir"))) return false; await fb.remove("ferias", r.id); aviso("Férias excluídas."); lista(); } },
      { texto: "💾 Salvar", onclick: () => grava(false) }, { texto: "✅ Confirmar férias", tipo: "primario", onclick: () => grava(true) }], true);
  }

  // ---------- lista ----------
  async function lista() {
    const todas = (await dados.consulta("ferias", ctx)).map(r => ({ ...r, f: porId[r.func_id] || {} }));
    const unis = [...new Set(todas.map(r => r.f.unidade).filter(Boolean))].sort(), cargos = [...new Set(todas.map(r => r.f.cargo).filter(Boolean))].sort();
    const anos = [...new Set(todas.map(r => r.saida.slice(0, 4)))].sort().reverse();
    const selUni = h("select", {}, opcoes(unis, "", "Todas")), busca = h("input", { type: "search" }), stat = h("select", {}, ["Todas", "A confirmar", "Confirmadas"].map(o => h("option", {}, o)));
    const selAno = h("select", {}, opcoes(anos, "", "Todos")), selCargo = h("select", {}, opcoes(cargos, "", "Todos"));
    const selMes = h("select", {}, h("option", { value: "" }, "Todos"), ...R.MESES.map((m, i) => h("option", { value: String(i + 1).padStart(2, "0") }, `${String(i + 1).padStart(2, "0")} - ${m}`)));
    const fut = h("input", { type: "checkbox" }), corpo = h("div");
    const desenha = () => {
      const q = semAcento(busca.value), hoje = R.hojeISO();
      const l = todas.filter(r => (!selUni.value || r.f.unidade === selUni.value) && (!q || semAcento(r.f.nome).includes(q)) && (stat.value === "Todas" || !!r.confirmada === (stat.value === "Confirmadas"))
        && (!selAno.value || r.saida.slice(0, 4) === selAno.value) && (!selCargo.value || r.f.cargo === selCargo.value) && (!selMes.value || r.saida.slice(5, 7) === selMes.value) && (!fut.checked || r.saida >= hoje));
      if (!l.length) return corpo.replaceChildren(h("p", { class: "mudo" }, "Nenhuma férias encontrada com esses filtros."));
      const meses = {}; l.forEach(r => (meses[r.saida.slice(0, 7)] = meses[r.saida.slice(0, 7)] || []).push(r));
      corpo.replaceChildren(...Object.keys(meses).sort().flatMap(ym => [h("h3", {}, `${R.MESES[+ym.slice(5) - 1].toUpperCase()} ${ym.slice(0, 4)}`),
        h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Colaborador", "Unidade", "Cargo", "Admissão", "Período ref.", "Saída", "Retorno", "Dias", "Status", "Obs."].map(c => h("th", {}, c)))),
          h("tbody", {}, ordena(meses[ym], r => r.saida + r.f.nome).map(r => h("tr", { class: "clic", onclick: () => abre(r) }, h("td", {}, r.f.nome), h("td", {}, r.f.unidade), h("td", {}, r.f.cargo), h("td", {}, R.brData(r.f.admissao)),
            h("td", {}, r.periodo), h("td", {}, R.brData(r.saida)), h("td", {}, R.brData(r.retorno)), h("td", {}, r.dias), h("td", {}, r.confirmada ? "✅ Confirmada" : "⏳ A confirmar"), h("td", {}, r.situacao || ""))))))]));
    };
    [selUni, busca, stat, selAno, selCargo, selMes, fut].forEach(c => c.addEventListener("input", desenha));
    area.replaceChildren(h("h3", {}, "Filtros"), h("div", { class: "grade" }, campo("Unidade", selUni), campo("Nome contém", busca), campo("Situação", stat), campo("Ano da saída", selAno), campo("Cargo", selCargo), campo("Mês da saída", selMes),
      h("label", { class: "check", style: "align-self:end" }, fut, "Só de hoje em diante")), corpo);
    desenha();
  }
  el.append(h("h2", {}, "Programação de férias"), h("p", { class: "mudo" }, "Programe abaixo. Clique em uma linha da lista para editar, confirmar ou excluir. Férias confirmadas só o administrador libera."), progForm, area);
  lista();
}
