import { h, campo, opcoes, aviso, confirma, pinta, mascaraHora, semAcento } from "../util.js";
import * as fb from "../fb.js";
import * as dados from "../dados.js";
import * as V from "../verbas.js";
import { escolheFunc, tabelaSel, seletorCompetencia, estado } from "../ui.js";
import { controleHorasExcel, baixar } from "../excel.js";
import { MESES, brData as br } from "../regras.js";

export async function render(el, ctx) {
  el.append(h("h2", {}, "Banco de horas"), h("p", { class: "mudo" }, "Para quem não recebe hora extra: lance as horas a mais (crédito) e a menos (débito). O saldo vai acumulando de um mês para o outro."));
  const fs = await dados.funcionarios(ctx), porId = Object.fromEntries(fs.map(f => [f.id, f])), ativos = fs.filter(dados.ativo);
  const area = h("div");
  const pessoa = escolheFunc(ativos), dia = h("input", { type: "date" }), tipo = h("select", {}, V.TIPOS_BANCO.map(t => h("option", {}, t))), tempo = mascaraHora(h("input", { placeholder: "HH:MM", size: 6 }));
  const motivo = h("input", { placeholder: "Ex.: ALMOÇO MACK, EMENDA DE FERIADO" }), ent = mascaraHora(h("input", { placeholder: "HH:MM", size: 6 })), sai = mascaraHora(h("input", { placeholder: "HH:MM", size: 6 }));
  const lancar = async ev => {
    const f = pessoa.valor(); if (!f || !dia.value) return aviso("Escolha o funcionário e a data.", "erro");
    const min = V.parseHHMM(tempo.value); if (!min) return aviso("Informe o tempo no formato HH:MM (ex.: 00:45).", "erro");
    const bt = ev.currentTarget; bt.disabled = true;
    try {
      await fb.adiciona("banco_horas", { func_id: f.id, unidade: f.unidade || "", data: dia.value, motivo: motivo.value.trim().toUpperCase(), entrada: ent.value, saida: sai.value, minutos: min, tipo: tipo.value });
      aviso(`${tipo.value.split(" ")[0]} de ${V.hm(min)} lançado para ${f.nome}.`); [dia, tempo, motivo, ent, sai].forEach(x => { x.value = ""; }); pessoa.limpa(); desenha();
    } catch (e) { aviso("Não lançou: " + ctx.msgErro(e), "erro"); } finally { bt.disabled = false; }
  };
  el.append(h("details", { class: "caixa", open: true }, h("summary", {}, h("b", {}, "➕ Novo lançamento")), pessoa.el,
    h("div", { class: "grade" }, campo("Dia", dia), campo("Tipo", tipo), campo("Tempo (HH:MM)", tempo), campo("Motivo", motivo), campo("Entrada (opcional)", ent), campo("Saída (opcional)", sai)),
    h("div", { class: "barra" }, h("button", { class: "btn primario", onclick: lancar }, "Lançar")),
    h("p", { class: "mudo" }, "Saldo que já existia antes de usar o sistema: lance como crédito ou débito com a data do último dia do mês anterior e o motivo SALDO ANTERIOR.")),
    seletorCompetencia(() => desenha()), area);

  async function desenha() {
    pinta(area, h("p", { class: "mudo" }, "Carregando…"));
    const { ano, mes } = estado, todos = await dados.consulta("banco_horas", ctx);
    const nome = h("input", { type: "search", placeholder: "nome contém" }), uni = h("select", {}, opcoes([...new Set(fs.map(f => f.unidade).filter(Boolean))].sort(), "", "Todas"));
    const corpo = h("div"), escolha = h("select", {});
    const pinta2 = () => {
      const q = semAcento(nome.value), ok = f => f && (!uni.value || f.unidade === uni.value) && (!q || semAcento(f.nome).includes(q));
      const res = V.resumoBanco(todos, porId, ano, mes).filter(r => ok(porId[r.func_id]));
      const [ini, fim] = V.limitesMes(ano, mes), ls = todos.filter(l => l.data >= ini && l.data <= fim && ok(porId[l.func_id])).sort((a, b) => (porId[a.func_id].nome).localeCompare(porId[b.func_id].nome, "pt-BR") || a.data.localeCompare(b.data));
      escolha.replaceChildren(h("option", { value: "" }, "Escolha…"), ...res.map(r => h("option", { value: r.func_id }, r.nome)));
      const botoes = h("div", { class: "barra" });
      const tab = tabelaSel([{ t: "Nome", f: l => porId[l.func_id].nome }, { t: "Dia", f: l => br(l.data) }, { t: "Tipo", f: l => l.tipo }, { t: "Tempo", f: l => V.hm(l.minutos) }, { t: "Motivo", f: l => l.motivo }, { t: "Entrada", f: l => l.entrada }, { t: "Saída", f: l => l.saida }], ls,
        { vazio: "Nenhum lançamento neste mês para o filtro escolhido.", aoMudar: () => { const m = tab.marcados(); pinta(botoes, m.length > 0 && h("button", { class: "btn perigo", onclick: async () => {
          if (await confirma(`Excluir ${m.length} selecionado(s)?`, "Excluir")) { await fb.removeVarios("banco_horas", m.map(x => x.id)); aviso("Excluído(s)."); desenha(); } } }, `🗑 Excluir ${m.length} selecionado(s)`)); } });
      pinta(corpo, h("h3", {}, `Saldo — ${MESES[mes - 1]}/${ano}`), !res.length ? h("p", { class: "mudo" }, "Nenhum lançamento de banco de horas até esta competência.") :
        h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Matrícula", "Nome", "Unidade", "Saldo anterior", "Crédito no mês", "Débito no mês", "Saldo acumulado"].map(c => h("th", {}, c)))),
          h("tbody", {}, res.map(r => h("tr", {}, h("td", {}, r.matricula || ""), h("td", {}, r.nome), h("td", {}, r.unidade || ""), h("td", {}, V.hm(r.anterior)), h("td", {}, V.hm(r.credito)), h("td", {}, V.hm(r.debito)), h("td", {}, h("b", {}, V.hm(r.saldo)))))))),
        h("h3", {}, "Lançamentos do mês"), tab.el, botoes);
    };
    const baixa = async () => {
      const f = porId[escolha.value]; if (!f) return aviso("Escolha o funcionário.", "erro");
      const [ini, fim] = V.limitesMes(ano, mes), mine = todos.filter(l => String(l.func_id) === String(f.id));
      baixar(await controleHorasExcel(f, mine.filter(l => l.data >= ini && l.data <= fim), V.saldoAntes(mine, f.id, ano, mes), ano, mes, V.hm), `Controle_de_horas_${f.nome.split(" ")[0]}_${ano}-${String(mes).padStart(2, "0")}.xlsx`);
    };
    [nome, uni].forEach(x => x.addEventListener("input", pinta2));
    pinta(area, h("div", { class: "grade" }, campo("Unidade", uni), campo("Nome contém", nome)), corpo, h("h3", {}, "Baixar controle de horas (modelo da planilha)"),
      h("div", { class: "barra" }, campo("Funcionário", escolha), h("button", { class: "btn", onclick: baixa }, "⬇ Baixar Excel do controle de horas")));
    pinta2();
  }
  desenha();
}
