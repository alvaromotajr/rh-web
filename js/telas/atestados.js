import { h, campo, opcoes, aviso, confirma, ordena, semAcento } from "../util.js";
import * as fb from "../fb.js";
import * as dados from "../dados.js";
import * as R from "../regras.js";
import { CIDS } from "../cids.js";
import { escolheFunc, tabelaSel, confirmaAvisos } from "../ui.js";

const TIPOS = ["ATESTADO", "DECLARAÇÃO DE HORAS"];

export async function render(el, ctx) {
  const [fs, cidsSalvos] = await Promise.all([dados.funcionarios(ctx), fb.lista("cids").catch(() => [])]);
  const porId = Object.fromEntries(fs.map(f => [f.id, f])), ativos = fs.filter(dados.ativo);
  const descCid = cod => { cod = String(cod || "").trim().toUpperCase(); return CIDS[cod] || cidsSalvos.find(c => c.codigo === cod)?.descricao || ""; };
  const area = h("div");

  const pessoa = escolheFunc(ativos);
  const tipo = h("select", {}, TIPOS.map(t => h("option", {}, t))), data = h("input", { type: "date" });
  const dias = h("input", { type: "number", min: 0, step: 1 }), cid = h("input", { placeholder: "ex.: S61, T20, M54" }), desc = h("input");
  const rData = h("span", {}, "Data de afastamento"), blocoAtest = h("div", { class: "grade" }, campo("Dias de afastamento", dias), campo("Nº do CID", cid), campo("Descrição do CID", desc));
  const troca = () => { const a = tipo.value === "ATESTADO"; rData.textContent = a ? "Data de afastamento" : "Data da declaração"; blocoAtest.style.display = a ? "" : "none"; };
  let auto = false;   // a descrição atual veio da lista de CIDs (e não foi digitada)
  const mostraCid = () => {
    const d = descCid(cid.value);
    if (d) { desc.value = d; desc.disabled = true; auto = true; }
    else { if (auto) desc.value = ""; desc.disabled = false; auto = false; desc.placeholder = cid.value.trim() ? "CID novo: digite a descrição" : ""; }
  };
  tipo.addEventListener("change", troca); cid.addEventListener("input", mostraCid); troca();

  const registrar = async () => {
    const f = pessoa.valor(); if (!f || !data.value) return aviso("Selecione o funcionário e informe a data.", "erro");
    const atest = tipo.value === "ATESTADO", n = +dias.value || 0;
    if (atest && (n < 1 || !cid.value.trim())) return aviso("Informe os dias de afastamento e o CID.", "erro");
    const dp = await dados.daPessoa(f, ctx);
    if (!(await confirmaAvisos(R.paraAtestado(dp, tipo.value, data.value, n)))) return;
    const d = descCid(cid.value) || desc.value.trim();
    try {
      await fb.adiciona("atestados", { func_id: f.id, unidade: f.unidade || "", tipo: tipo.value, data: data.value, retorno: atest ? R.addDias(data.value, n) : null, dias: atest ? n : null,
        cid: atest ? cid.value.trim().toUpperCase() : null, descricao: atest ? d : null });
      if (atest && d && !descCid(cid.value)) { await fb.salva("cids", cid.value.trim().toUpperCase(), { codigo: cid.value.trim().toUpperCase(), descricao: d }).catch(() => {}); cidsSalvos.push({ codigo: cid.value.trim().toUpperCase(), descricao: d }); }
      aviso(`${tipo.value === "ATESTADO" ? "Atestado" : "Declaração de horas"} registrado para ${f.nome}.`);
      pessoa.limpa(); data.value = dias.value = cid.value = desc.value = ""; desc.disabled = false; lista();
    } catch (e) { aviso("Não registrou: " + ctx.msgErro(e), "erro"); }
  };

  async function lista() {
    const todos = (await dados.consulta("atestados", ctx)).map(a => ({ ...a, f: porId[a.func_id] || {} }));
    const nome = h("input", { type: "search" }), uni = h("select", {}, opcoes([...new Set(todos.map(a => a.f.unidade).filter(Boolean))].sort(), "", "Todas")), tp = h("select", {}, opcoes(TIPOS, "", "Todos"));
    const fcid = h("input", { type: "search" }), de = h("input", { type: "date" }), ate = h("input", { type: "date" }), corpo = h("div"), botoes = h("div", { class: "barra" }); let tab;
    const desenha = () => {
      const q = semAcento(nome.value), c = fcid.value.trim().toUpperCase();
      const l = ordena(todos.filter(a => (!q || semAcento(a.f.nome).includes(q)) && (!uni.value || a.f.unidade === uni.value) && (!tp.value || a.tipo === tp.value) && (!c || (a.cid || "").includes(c))
        && (!de.value || a.data >= de.value) && (!ate.value || a.data <= ate.value)), a => a.data).reverse();
      tab = tabelaSel([{ t: "Nome", f: a => a.f.nome }, { t: "Unidade", f: a => a.f.unidade }, { t: "Cargo", f: a => a.f.cargo }, { t: "Tipo", f: a => a.tipo }, { t: "Data", f: a => R.brData(a.data) },
        { t: "Retorno", f: a => R.brData(a.retorno) }, { t: "Dias", f: a => a.dias ?? "" }, { t: "CID", f: a => a.cid || "" }, { t: "Descrição", f: a => a.descricao || "" }], l,
        { vazio: "Nenhum documento registrado.", aoMudar: () => { const m = tab.marcados(); botoes.replaceChildren(...(m.length ? [h("button", { class: "btn perigo", onclick: async () => {
          if (await confirma(`Excluir ${m.length} selecionado(s)?`, "Excluir")) { await fb.removeVarios("atestados", m.map(x => x.id)); aviso("Excluído(s)."); lista(); } } }, `🗑 Excluir ${m.length} selecionado(s)`)] : [])); } });
      corpo.replaceChildren(h("p", { class: "mudo" }, `${l.length} registro(s)`), tab.el);
    };
    [nome, uni, tp, fcid, de, ate].forEach(x => x.addEventListener("input", desenha));
    area.replaceChildren(h("h3", {}, "Pesquisar"), h("div", { class: "grade" }, campo("Nome", nome), campo("Unidade", uni), campo("Tipo", tp), campo("CID", fcid), campo("Data de", de), campo("Data até", ate)), botoes, corpo);
    desenha();
  }
  el.append(h("h2", {}, "Atestados e declarações"), h("div", { class: "caixa aviso-amarelo" }, "Dados de saúde são sensíveis (LGPD): esta tela só aparece para quem tem permissão. Licença-maternidade, INSS e licença sem vencimento não são atestados: lance em Afastamentos."),
    h("div", { class: "caixa" }, pessoa.el, h("div", { class: "grade", style: "margin-top:12px" }, campo("Tipo de documento", tipo), h("label", { class: "campo" }, rData, data)), h("div", { style: "margin-top:12px" }, blocoAtest),
      h("div", { class: "barra", style: "margin-top:12px" }, h("button", { class: "btn primario", onclick: registrar }, "Registrar"))), area);
  lista();
}
