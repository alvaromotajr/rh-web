import { h, campo, opcoes, aviso, confirma, ordena, semAcento } from "../util.js";
import * as fb from "../fb.js";
import * as dados from "../dados.js";
import * as R from "../regras.js";
import * as F from "../fechamento.js";
import { seletorCompetencia, escolheFunc, tabelaSel, confirmaAvisos, estado } from "../ui.js";

export const TIPOS_HE = ["1 - ADICIONAL NOTURNO", "2 - HORA EXTRA NOTURNA", "3 - HORA EXTRA 50%", "4 - HORA EXTRA 100%"];
const carregaXLSX = () => window.XLSX ? Promise.resolve(window.XLSX) : new Promise((ok, no) => {
  const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
  s.onload = () => ok(window.XLSX); s.onerror = () => no(new Error("Não consegui carregar o leitor de Excel. Confira a internet.")); document.head.append(s);
});
const hora = el => h("input", { placeholder: "HH:MM", inputmode: "numeric", oninput: e => R.maskHora(e.target), ...(el || {}) });

export async function render(el, ctx) {
  const [fs, extrasFer] = await Promise.all([dados.funcionarios(ctx), fb.lista("feriados_extras").catch(() => [])]);
  const porId = Object.fromEntries(fs.map(f => [f.id, f]));
  const ativos = fs.filter(dados.ativo);
  const area = h("div"), compAtual = () => R.comp(estado.ano, estado.mes), jan = () => R.janela(estado.ano, estado.mes);
  const recarrega = () => lista();

  // ---------- formulário de lançamento / edição ----------
  let editando = null;
  const pessoa = escolheFunc(ativos);
  const tipo = h("select", {}, opcoes(TIPOS_HE, "", "Selecione"));
  const dia = h("input", { type: "date" });
  const manual = h("input", { type: "checkbox", onchange: () => troca() });
  const horasMan = hora(), ent = hora(), sai = hora(), desc = h("input", { type: "checkbox" });
  const total = h("p", { class: "mudo" });
  const blocoMan = h("div", { class: "grade" }, campo("Quantidade de horas", horasMan));
  const blocoAuto = h("div", { class: "grade" }, campo("Entrada", ent), campo("Saída", sai), h("label", { class: "check", style: "align-self:end" }, desc, "Teve descanso (desconta 1 hora)"));
  const troca = () => { blocoMan.style.display = manual.checked ? "" : "none"; blocoAuto.style.display = manual.checked ? "none" : ""; calcTotal(); };
  const calcTotal = () => {
    const e = R.parseHHMM(ent.value), s = R.parseHHMM(sai.value);
    total.textContent = manual.checked || e == null || s == null ? "" : (R.calcMinutos(e, s, desc.checked) > 0 ? `Total a pagar: ${R.minHHMM(R.calcMinutos(e, s, desc.checked))}` : "⚠ O total deu zero ou negativo.");
  };
  [ent, sai, desc].forEach(x => x.addEventListener("input", calcTotal));
  const aviso_edicao = h("div");
  const btnSalvar = h("button", { class: "btn primario", onclick: salvar }, "Registrar hora extra");
  const btnCancela = h("button", { class: "btn", style: "display:none", onclick: () => limpa() }, "Cancelar edição");
  function limpa() {
    editando = null; dia.value = ""; horasMan.value = ent.value = sai.value = ""; desc.checked = false; pessoa.limpa(); tipo.value = "";
    btnSalvar.textContent = "Registrar hora extra"; btnCancela.style.display = "none"; aviso_edicao.replaceChildren(); calcTotal();
  }
  async function salvar() {
    const f = pessoa.valor();
    if (!f) return aviso("Selecione o funcionário.", "erro");
    if (!tipo.value) return aviso("Selecione o tipo.", "erro");
    if (!dia.value) return aviso("Escolha a data.", "erro");
    const [ini, fim] = jan();
    if (dia.value < ini || dia.value > fim) return aviso(`A data precisa estar entre ${R.brData(ini)} e ${R.brData(fim)} (competência escolhida). Para outra data, troque a competência lá em cima.`, "erro");
    let m, e = null, s = null, d = 0;
    if (manual.checked) { m = R.parseHHMM(horasMan.value); if (!m) return aviso("Quantidade inválida (use HH:MM).", "erro"); }
    else {
      const pe = R.parseHHMM(ent.value), ps = R.parseHHMM(sai.value);
      if (pe == null || ps == null) return aviso("Informe a entrada e a saída (HH:MM).", "erro");
      d = desc.checked ? 1 : 0; m = R.calcMinutos(pe, ps, d);
      if (m <= 0) return aviso("O total deu zero ou negativo. Confira entrada, saída e o descanso de 1 hora.", "erro");
      e = R.minHHMM(pe); s = R.minHHMM(ps);
    }
    const dp = await dados.daPessoa(f, ctx);
    if (!(await confirmaAvisos(R.paraHE(dp, dia.value, tipo.value, editando?.id), "Registrar hora extra mesmo assim"))) return;
    const reg = { func_id: f.id, unidade: f.unidade || "", tipo: tipo.value, data: dia.value, minutos: m, entrada: e, saida: s, descanso: d, comp: R.compDaData(dia.value) };
    try {
      if (editando) { await fb.salva("horas_extras", editando.id, reg); aviso(`Hora extra de ${f.nome} alterada.`); }
      else { await fb.adiciona("horas_extras", reg); aviso(`Hora extra registrada para ${f.nome} (${R.minHHMM(m)}).`); }
      limpa(); recarrega();
    } catch (er) { aviso("Não salvou: " + ctx.msgErro(er), "erro"); }
  }
  function edita(r) {
    const f = ativos.find(x => x.id === r.func_id);
    if (!f) return aviso("Esse funcionário não está mais ativo; não dá para editar este lançamento.", "erro");
    editando = r; pessoa.escolhe(f.id); tipo.value = r.tipo; dia.value = r.data;
    manual.checked = !r.entrada; horasMan.value = R.minHHMM(r.minutos); ent.value = r.entrada || ""; sai.value = r.saida || ""; desc.checked = !!r.descanso; troca();
    btnSalvar.textContent = "💾 Salvar alteração"; btnCancela.style.display = "";
    aviso_edicao.replaceChildren(h("div", { class: "caixa aviso-amarelo" }, "✏️ Editando um lançamento. Altere o que precisar e clique em “Salvar alteração”."));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  troca();

  // ---------- lançar um período ----------
  function painelPeriodo() {
    const p = escolheFunc(ativos, "Funcionário", async f => { dp = f ? await dados.daPessoa(f, ctx) : null; atualiza(); });
    let dp = null;
    const tp = h("select", {}, opcoes(TIPOS_HE, "", "Selecione")), de = h("input", { type: "date" }), ate = h("input", { type: "date" });
    const fds = h("input", { type: "checkbox", checked: true }), fer = h("input", { type: "checkbox" }), man = h("input", { type: "checkbox", checked: true });
    const hs = hora(), pe = hora(), ps = hora(), pd = h("input", { type: "checkbox" });
    const blMan = h("div", { class: "grade" }, campo("Horas por dia", hs)), blAuto = h("div", { class: "grade", style: "display:none" }, campo("Entrada", pe), campo("Saída", ps), h("label", { class: "check", style: "align-self:end" }, pd, "Teve descanso (desconta 1 hora)"));
    const saida = h("div"), pulados = new Set();
    let itens = [], minDia = 0;
    const btn = h("button", { class: "btn primario", disabled: true, onclick: lanca }, "Lançar");
    function atualiza() {
      blMan.style.display = man.checked ? "" : "none"; blAuto.style.display = man.checked ? "none" : "";
      const f = p.valor();
      let ee = null, ss = null;
      if (man.checked) minDia = R.parseHHMM(hs.value) || 0;
      else { ee = R.parseHHMM(pe.value); ss = R.parseHHMM(ps.value); minDia = ee != null && ss != null ? R.calcMinutos(ee, ss, pd.checked) : 0; }
      itens = []; btn.disabled = true; btn.textContent = "Lançar";
      if (!(f && dp && tp.value && de.value && ate.value && minDia > 0)) return saida.replaceChildren(h("p", { class: "mudo" }, "Preencha funcionário, tipo, período e horas para ver a conferência."));
      if (ate.value < de.value) return saida.replaceChildren(h("p", { class: "erro-texto" }, "A data final é antes da inicial."));
      if (R.diffDias(ate.value, de.value) > 62) return saida.replaceChildren(h("p", { class: "erro-texto" }, "O período está muito grande (mais de 62 dias). Confira as datas."));
      const feri = R.feriadosEntre(de.value, ate.value, extrasFer), linhas = [];
      for (let d = de.value; d <= ate.value; d = R.addDias(d, 1)) {
        if (fds.checked && R.diaSem(d) >= 5) continue;
        if (fer.checked && feri.has(d)) continue;
        const av = R.paraHE(dp, d, tp.value), pulou = pulados.has(d);
        if (!pulou && !av.length) itens.push({ d, e: ee, s: ss });
        linhas.push({ d, av, pulou });
      }
      const tab = h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Não trabalhou", "Data", "Competência", "Horas", "Situação"].map(c => h("th", {}, c)))),
        h("tbody", {}, linhas.map(l => h("tr", {}, h("td", {}, h("input", { type: "checkbox", checked: l.pulou, onchange: ev => { ev.target.checked ? pulados.add(l.d) : pulados.delete(l.d); atualiza(); } })),
          h("td", {}, `${R.NOMES_DIA[R.diaSem(l.d)]} ${R.brData(l.d)}`), h("td", {}, R.compBr(R.compDaData(l.d))), h("td", {}, R.minHHMM(minDia)),
          h("td", {}, l.pulou ? "pulado" : l.av.length ? "⚠ pulado: " + l.av[0] : "OK"))))));
      saida.replaceChildren(tab, linhas.some(l => l.av.length && !l.pulou) ? h("p", { class: "mudo" }, "Os dias com ⚠ não serão lançados (já existe lançamento, férias, falta, atestado ou afastamento). Lance esses à mão, se precisar.") : null,
        h("p", { class: "mudo" }, `Vai lançar ${itens.length} dia(s) — total ${R.minHHMM(minDia * itens.length)}.`));
      btn.disabled = !itens.length; btn.textContent = `✅ Lançar ${itens.length} dia(s)`;
    }
    async function lanca() {
      const f = p.valor();
      try {
        await fb.lote(itens.map(i => ({ col: "horas_extras", id: fb.novoId("horas_extras"), dados: { func_id: f.id, unidade: f.unidade || "", tipo: tp.value, data: i.d, minutos: minDia,
          entrada: i.e != null ? R.minHHMM(i.e) : null, saida: i.s != null ? R.minHHMM(i.s) : null, descanso: pd.checked && !man.checked ? 1 : 0, comp: R.compDaData(i.d) } })));
        aviso(`${itens.length} dia(s) lançado(s) para ${f.nome} (${tp.value.slice(4).toLowerCase()}), total ${R.minHHMM(minDia * itens.length)}.`);
        pulados.clear(); de.value = ate.value = hs.value = pe.value = ps.value = ""; dp = null; p.limpa(); atualiza(); recarrega();
      } catch (er) { aviso("Não lançou: " + ctx.msgErro(er), "erro"); }
    }
    [tp, de, ate, fds, fer, man, hs, pe, ps, pd].forEach(x => x.addEventListener("input", atualiza));
    atualiza();
    return h("details", { class: "caixa" }, h("summary", {}, "📅 Lançar um período (vários dias de uma vez)"),
      h("p", { class: "mudo" }, "Escolha a pessoa, o tipo, de que dia até que dia e quantas horas por dia. O sistema cria um lançamento para cada dia. Vale para qualquer data (cada dia vai para a competência dele)."),
      p.el, h("div", { class: "grade", style: "margin-top:12px" }, campo("Tipo", tp), campo("De", de), campo("Até", ate)),
      h("div", { class: "grade", style: "margin:10px 0" }, h("label", { class: "check" }, fds, "Pular sábados e domingos"), h("label", { class: "check" }, fer, "Pular feriados"),
        h("label", { class: "check" }, man, "Digitar as horas por dia (sem entrada e saída)")), blMan, blAuto, saida, h("div", { class: "barra" }, btn));
  }

  // ---------- importar fechamento das unidades ----------
  function painelFechamento() {
    const arq = h("input", { type: "file", accept: ".xlsx" }), saida = h("div");
    arq.addEventListener("change", async () => {
      saida.replaceChildren(); const f = arq.files[0]; if (!f) return;
      let lidos;
      try { const X = await carregaXLSX(); lidos = F.ler(X, new Uint8Array(await f.arrayBuffer())); }
      catch (e) { return saida.replaceChildren(h("div", { class: "caixa erro" }, "Não consegui ler essa planilha: " + e.message)); }
      if (!lidos.length) return saida.replaceChildren(h("p", { class: "erro-texto" }, "Não achei horas extras nessa planilha."));
      const [ini, fim] = jan();
      const existentes = await dados.consulta("horas_extras", ctx, [["comp", "==", compAtual()]]);
      const ja = new Set(existentes.map(x => [x.func_id, x.tipo, x.data, x.minutos].join("|")));
      const abas = new Map(); lidos.forEach(l => abas.set(l.aba, l.nome));
      const selects = new Map();
      const linhasMapa = [...abas].map(([aba, nome]) => {
        const cod = F.casar(nome, ativos), sel = h("select", {}, h("option", { value: "" }, "— ignorar —"), ...ordena(ativos, x => x.nome).map(x => h("option", { value: x.id, selected: x.id === cod }, `${x.nome} (${x.id})`)));
        sel.addEventListener("change", conferir); selects.set(aba, sel);
        return h("tr", {}, h("td", {}, aba), h("td", {}, nome), h("td", {}, sel), h("td", {}, lidos.filter(l => l.aba === aba).length));
      });
      const conf = h("div"), btn = h("button", { class: "btn primario", onclick: importa }, "Importar");
      let ok = [];
      function conferir() {
        ok = []; const prev = lidos.map(l => {
          const fid = selects.get(l.aba).value; let sit;
          if (!fid) sit = "sem funcionário"; else if (l.data < ini || l.data > fim) sit = "fora do período";
          else if (ja.has([fid, l.tipo, l.data, l.minutos].join("|"))) sit = "já lançado"; else { sit = "OK"; ok.push({ ...l, fid }); }
          return { l, fid, sit };
        });
        const tot = {}; ok.forEach(l => tot[l.tipo.slice(4)] = (tot[l.tipo.slice(4)] || 0) + l.minutos);
        const fora = prev.filter(p => p.sit === "fora do período").length;
        conf.replaceChildren(h("p", {}, h("b", {}, "2. Conferência"), ` — período da competência: ${R.brData(ini)} a ${R.brData(fim)}`),
          h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Funcionário", "Tipo", "Data", "Entrada", "Saída", "Horas", "Justificativa", "Situação"].map(c => h("th", {}, c)))),
            h("tbody", {}, prev.map(({ l, fid, sit }) => h("tr", {}, h("td", {}, porId[fid]?.nome || l.nome), h("td", {}, l.tipo.slice(4)), h("td", {}, R.brData(l.data)), h("td", {}, l.entrada), h("td", {}, l.saida),
              h("td", {}, R.minHHMM(l.minutos)), h("td", {}, l.justificativa), h("td", {}, sit)))))),
          fora ? h("p", { class: "erro-texto" }, `${fora} lançamento(s) com data fora do período (não serão importados). Confira se escolheu a competência certa lá em cima.`) : null,
          prev.some(p => p.sit === "já lançado") ? h("p", { class: "mudo" }, "Os “já lançado” já existem no sistema com a mesma data, tipo e horas; não serão repetidos.") : null,
          ok.length ? h("p", { class: "mudo" }, "Vai importar: " + Object.entries(tot).map(([k, v]) => `${k}: ${R.minHHMM(v)}`).join(" • ")) : null);
        btn.disabled = !ok.length; btn.textContent = `✅ Importar ${ok.length} lançamento(s)`;
      }
      async function importa() {
        try {
          await fb.lote(ok.map(l => ({ col: "horas_extras", id: fb.novoId("horas_extras"), dados: { func_id: l.fid, unidade: porId[l.fid]?.unidade || "", tipo: l.tipo, data: l.data, minutos: l.minutos,
            entrada: l.entrada || null, saida: l.saida || null, descanso: 0, comp: R.compDaData(l.data) } })));
          aviso(`${ok.length} lançamento(s) de horas extras importado(s) da planilha de fechamento.`); arq.value = ""; saida.replaceChildren(); recarrega();
        } catch (er) { aviso("Não importou: " + ctx.msgErro(er), "erro"); }
      }
      saida.replaceChildren(h("p", {}, h("b", {}, "1. Confira quem é quem"), " (mude se o sistema errou ou não achou)"),
        h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Aba", "Nome na planilha", "Funcionário no sistema", "Lançamentos"].map(c => h("th", {}, c)))), h("tbody", {}, linhasMapa))), conf, h("div", { class: "barra" }, btn));
      conferir();
    });
    return h("details", { class: "caixa" }, h("summary", {}, "📎 Importar fechamento de horas (planilha das unidades)"),
      h("p", { class: "mudo" }, "Anexe a planilha que vem das unidades (uma aba por funcionário). O sistema lê as horas extras 50%, 100% e noturnas, mostra tudo para você conferir e só lança quando você clicar em Importar."),
      campo("Planilha de fechamento (.xlsx)", arq), saida);
  }

  // ---------- lista ----------
  async function lista() {
    const linhas = await dados.consulta("horas_extras", ctx, [["comp", "==", compAtual()]]);
    const busca = h("input", { type: "search", placeholder: "Filtrar por nome" }), ord = h("select", {}, h("option", {}, "Data"), h("option", {}, "Nome"));
    const selUni = h("select", {}, h("option", { value: "" }, "Todas"), ...[...new Set(linhas.map(l => l.unidade).filter(Boolean))].sort().map(u => h("option", {}, u)));
    const corpo = h("div"), botoes = h("div", { class: "barra" }); let tab;
    const nome = x => porId[x.func_id]?.nome || "";
    const desenha = () => {
      const q = semAcento(busca.value);
      let l = linhas.filter(x => (!selUni.value || x.unidade === selUni.value) && (!q || semAcento(nome(x)).includes(q)));
      l = ord.value === "Nome" ? ordena(l, x => nome(x) + x.data) : ordena(l, x => x.data + nome(x));
      tab = tabelaSel([{ t: "Matrícula", f: x => porId[x.func_id]?.matricula }, { t: "Nome", f: nome }, { t: "Unidade", f: x => x.unidade }, { t: "Tipo", f: x => x.tipo },
        { t: "Data", f: x => R.brData(x.data) }, { t: "Entrada", f: x => x.entrada || "" }, { t: "Saída", f: x => x.saida || "" }, { t: "Descanso", f: x => x.descanso ? "SIM" : "" }, { t: "Horas", f: x => R.minHHMM(x.minutos) }], l,
        { vazio: "Nenhum lançamento nesta competência.", aoMudar: acoes });
      corpo.replaceChildren(h("p", { class: "mudo" }, `${l.length} lançamento(s)`), tab.el);
    };
    const acoes = () => {
      const m = tab.marcados();
      botoes.replaceChildren(...[m.length === 1 && h("button", { class: "btn", onclick: () => edita(m[0]) }, "✏️ Editar selecionado"),
        m.length && h("button", { class: "btn perigo", onclick: async () => { if (await confirma(`Excluir ${m.length} lançamento(s)?`, "Excluir")) { await fb.removeVarios("horas_extras", m.map(x => x.id)); aviso("Excluído(s)."); lista(); } } }, `🗑 Excluir ${m.length}`)].filter(Boolean));
    };
    [busca, ord, selUni].forEach(c => c.addEventListener("input", desenha));
    const [ini, fim] = jan();
    area.replaceChildren(h("p", { class: "mudo" }, `Período da competência: ${R.brData(ini)} a ${R.brData(fim)} (dia 21 ao dia 20).`),
      h("div", { class: "barra" }, campo("Unidade", selUni), campo("Filtrar por nome", busca), campo("Organizar por", ord)), botoes, corpo);
    desenha();
  }

  el.append(h("h2", {}, "Horas extras"), seletorCompetencia(() => { limpa(); lista(); }), painelPeriodo(), painelFechamento(), aviso_edicao,
    h("div", { class: "caixa" }, pessoa.el, h("div", { class: "grade", style: "margin-top:12px" }, campo("Tipo", tipo), campo("Data", dia),
      h("label", { class: "check", style: "align-self:end" }, manual, "Digitar a quantidade de horas direto (sem entrada e saída)")),
      h("div", { style: "margin-top:12px" }, blocoMan, blocoAuto), total, h("div", { class: "barra" }, btnSalvar, btnCancela)), area);
  lista();
}
