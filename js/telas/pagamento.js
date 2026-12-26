import { pinta, h, campo, aviso, confirma, moeda, opcoes } from "../util.js";
import * as fb from "../fb.js";
import * as R from "../regras.js";
import * as P from "../pagamento.js";
import { carregaD, empresasDe } from "../basepag.js";
import { seletorCompetencia, estado, escolheFunc, tabelaSel } from "../ui.js";
import { salarioExcel, recibosExcel, baixar } from "../excel.js";
import * as PR from "../pdfrec.js";

const TODAS = "Todas as empresas", PADRAO_EMP = "DBSB Refeições Ltda.", PADRAO_END = "Rua Coronel Marques Ribeiro, 28 – Vila Guilherme – São Paulo / SP";

export async function render(el, ctx) {
  el.append(h("h2", {}, "Pagamento de salário"));
  if (!ctx.verSalario) { el.append(h("div", { class: "caixa erro" }, "Esta tela mostra valores. Peça ao administrador a permissão “pode ver salário”.")); return; }
  const corpo = h("div"), abas = h("div", { class: "abas" });
  let D = null, aba = "lista", fora = null, empresaLista = TODAS, empresaRec = null;
  const NOMES = [["lista", "Lista de pagamento"], ["extras", "Ajuda de custo por fora"], ["avulsos", "Lançamentos avulsos"], ["recibos", "Recibos"]];
  const pf = () => Object.fromEntries(D.fs.map(f => [f.id, f]));
  const salvaTudo = async up => { if (up.length) await fb.lote(up.map(u => ({ col: "salarios", id: u.id, dados: { ...D.salarios.find(s => s.id === u.id), ...u.dados } }))); };

  async function carrega(sincroniza = true) {
    D = await carregaD(ctx, estado.ano, estado.mes);
    if (sincroniza) {   // antecipações e avulsos programados entram sozinhos na lista já criada (só pela diferença)
      const up = [...P.sincronizarAntec(D, estado.ano, estado.mes)];
      if (up.length) { await salvaTudo(up); D = await carregaD(ctx, estado.ano, estado.mes); }
      const up2 = P.sincronizarAvulsos(D, estado.ano, estado.mes);
      if (up2.length) { await salvaTudo(up2); D = await carregaD(ctx, estado.ano, estado.mes); }
    }
  }
  async function tudo(sinc = true) { pinta(corpo, h("p", { class: "mudo" }, "Carregando…")); await carrega(sinc); desenha(); }
  function desenha() {
    pinta(abas, NOMES.map(([k, t]) => h("button", { class: aba === k ? "ativa" : "", onclick: () => { aba = k; desenha(); } }, t)));
    pinta(corpo, ({ lista: abaLista, extras: abaExtras, avulsos: abaAvulsos, recibos: abaRecibos })[aba]());
  }

  // ---------- lista de pagamento ----------
  function abaLista() {
    const empresas = empresasDe(D), sel = h("select", {}, opcoes([TODAS, ...empresas], empresaLista, null)), p = pf(), c = D.c;
    sel.addEventListener("change", () => { empresaLista = sel.value; desenha(); });
    const emp = empresaLista === TODAS ? null : empresaLista;
    const linhas = D.salarios.filter(s => p[s.func_id] && (!emp || p[s.func_id].empresa === emp))
      .sort((a, b) => (p[a.func_id].empresa || "").localeCompare(p[b.func_id].empresa || "", "pt-BR") || p[a.func_id].nome.localeCompare(p[b.func_id].nome, "pt-BR"));
    const avisosAnt = D.parcelas.filter(x => x.competencia === c && x.destino === "salario").map(x => { const a = D.antecs.find(y => y.id === x.antec_id), f = a && p[a.func_id]; return f ? `⚠ Descontar antecipação neste pagamento: ${f.nome} — ${moeda(x.valor)} (${a.tipo}). Já entra na coluna Descontos.` : null; }).filter(Boolean);
    const ed = linhas.map(l => ({ l, a: h("input", { type: "number", step: "0.01", class: "num", value: l.ajuda_custo ?? 0 }), d: h("input", { type: "number", step: "0.01", class: "num", value: l.descontos ?? 0 }), t: h("input", { type: "number", step: "0.01", class: "num", value: l.valor_total ?? 0 }), x: h("input", { type: "checkbox" }) }));
    ed.forEach(({ a, d, t }) => { const calc = () => { t.value = P.r2((+a.value || 0) - (+d.value || 0)).toFixed(2); }; a.addEventListener("input", calc); d.addEventListener("input", calc); });
    const tabela = linhas.length ? h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Retirar", "Nome", "Empresa", "Ajuda de custo", "Descontos", "Valor total"].map(x => h("th", {}, x)))),
      h("tbody", {}, ed.map(({ l, a, d, t, x }) => h("tr", {}, h("td", {}, x), h("td", {}, p[l.func_id].nome), h("td", {}, p[l.func_id].empresa), h("td", {}, a), h("td", {}, d), h("td", {}, t)))),
      h("tfoot", {}, h("tr", {}, h("td", {}, ""), h("td", {}, "TOTAL (ao salvar)"), h("td", {}, ""), h("td", { class: "dir" }, moeda(P.r2(linhas.reduce((s, l) => s + (+l.ajuda_custo || 0), 0)))), h("td", { class: "dir" }, moeda(P.r2(linhas.reduce((s, l) => s + (+l.descontos || 0), 0)))), h("td", { class: "dir" }, moeda(P.r2(linhas.reduce((s, l) => s + (+l.valor_total || 0), 0))))))))
      : h("p", { class: "mudo" }, "Nenhuma linha nesta competência. Clique em “Criar/completar lista”.");
    const incl = escolheFunc(D.fs.filter(f => !f.demissao && f.empresa && (!emp || f.empresa === emp)));
    return h("div", {}, avisosAnt.map(t => h("div", { class: "caixa aviso-amarelo" }, t)), painelPdf(),
      h("div", { class: "caixa" }, h("div", { class: "barra" }, campo("Empresa", sel),
        h("button", { class: "btn primario", onclick: async () => {
          const g = P.gerarListaSalario(D, estado.ano, estado.mes, emp); fora = g.fora;
          if (g.novas.length) await fb.lote(g.novas.map(n => ({ col: "salarios", id: P.idSal(c, n.func_id), dados: n })));
          aviso(g.novas.length ? `${g.novas.length} linha(s) criada(s).` : "A lista já está completa."); await tudo(false); } }, "Criar/completar lista da competência")),
        h("p", { class: "mudo" }, "Digite, conforme o recibo, a ajuda de custo e os descontos (o valor total é calculado, mas você pode corrigir). Fica de fora quem está afastado(a) o mês todo (dá para incluir à mão). Os valores ficam salvos por competência."),
        fora?.length > 0 && h("p", {}, "Ficaram de fora: " + fora.map(([n, m]) => `${n} (${m})`).join("; "))),
      tabela,
      linhas.length > 0 && h("div", { class: "barra", style: "margin-top:12px" },
        h("button", { class: "btn primario", onclick: async () => {
          const neg = ed.filter(e => +e.t.value < 0).map(e => p[e.l.func_id].nome);
          let alt = 0, ret = 0; const ops = [], rem = [];
          for (const { l, a, d, t, x } of ed) {
            if (x.checked) { rem.push(l.id); continue; }
            if (P.r2(+a.value) !== P.r2(l.ajuda_custo) || P.r2(+d.value) !== P.r2(l.descontos) || P.r2(+t.value) !== P.r2(l.valor_total)) { alt++; ops.push({ col: "salarios", id: l.id, dados: { ...l, id: undefined, ajuda_custo: +a.value, descontos: +d.value, valor_total: +t.value } }); }
          }
          ops.forEach(o => { delete o.dados.id; });
          if (ops.length) await fb.lote(ops); if (rem.length) { await fb.removeVarios("salarios", rem); ret = rem.length; }
          aviso(`Salvo: ${alt} alterado(s), ${ret} retirado(s).` + (neg.length ? " Atenção, valor total negativo: " + neg.join(", ") : ""), neg.length ? "erro" : "ok"); await tudo(false); } }, "💾 Salvar (e retirar os marcados)"),
        h("button", { class: "btn", onclick: async ev => { const bt = ev.currentTarget; bt.disabled = true; try { await baixar(await salarioExcel(linhas.map(l => ({ ...l, nome: p[l.func_id].nome, empresa: p[l.func_id].empresa })), { empresa: emp, ano: estado.ano, mes: estado.mes }), `Pagamento_Salario_${(emp || "Todas").replace(/ /g, "_")}_${estado.ano}-${String(estado.mes).padStart(2, "0")}.xlsx`); } catch (e) { aviso(e.message, "erro"); } bt.disabled = false; } }, "⬇ Baixar Excel")),
      h("details", { class: "caixa", style: "margin-top:14px" }, h("summary", {}, "Incluir alguém na lista"), incl.el,
        h("div", { class: "barra", style: "margin-top:10px" }, h("button", { class: "btn", onclick: async () => {
          const f = incl.valor(); if (!f) return aviso("Escolha o funcionário.", "erro");
          if (D.salarios.some(s => s.id === P.idSal(c, f.id))) return aviso("Essa pessoa já está na lista.", "erro");
          await fb.salva("salarios", P.idSal(c, f.id), { competencia: c, func_id: f.id, unidade: f.unidade || "", ajuda_custo: 0, descontos: 0, valor_total: 0, extra_aplicado: 0, desc_antec: 0, avulso_g: 0, avulso_d: 0 }, false);
          aviso(`${f.nome} incluído(a).`); await tudo(true); } }, "Incluir"))));
  }


  // ---------- importar recibos do contador (PDF) ----------
  function painelPdf() {
    const arq = h("input", { type: "file", accept: "application/pdf" }), saida = h("div"), c = D.c, funcs = D.fs.filter(f => !f.demissao), ex = P.extrasMes(D, estado.ano, estado.mes);
    arq.addEventListener("change", async () => {
      const f = arq.files[0]; if (!f) return pinta(saida, null);
      pinta(saida, h("p", { class: "mudo" }, "Lendo o PDF…"));
      let rs; try { rs = PR.casar(PR.lerMensal(await PR.textoPaginas(await PR.carregaPdf(), await f.arrayBuffer())), funcs); } catch (e) { return pinta(saida, h("div", { class: "caixa erro" }, "Não consegui ler: " + e.message)); }
      if (!rs.length) return pinta(saida, h("div", { class: "caixa aviso-amarelo" }, "Não encontrei recibos nesse PDF (ele precisa ter texto, não ser foto)."));
      const meses = [...new Set(rs.filter(r => r.competencia).map(r => `${String(r.competencia[1]).padStart(2, "0")}/${r.competencia[0]}`))], aqui = `${String(estado.mes).padStart(2, "0")}/${estado.ano}`;
      const ed = rs.map(r => ({ r, aj: h("input", { type: "number", step: "0.01", class: "num", value: r.func ? (ex[r.func.id]?.total || 0) : 0 }), de: h("input", { type: "number", step: "0.01", class: "num", value: 0 }), tot: h("td", { class: "dir" }) }));
      const valor = x => P.r2(x.r.liquido + (+x.aj.value || 0) - (+x.de.value || 0)), pronto = () => ed.filter(x => x.r.func && valor(x) > 0);
      const btn = h("button", { class: "btn primario", onclick: async ev => {
        const bt = ev.currentTarget; bt.disabled = true;
        try { const ops = pronto().map(x => { const old = D.salarios.find(s => s.id === P.idSal(c, x.r.func.id)); return { col: "salarios", id: P.idSal(c, x.r.func.id), mescla: true,
          dados: { competencia: c, func_id: x.r.func.id, unidade: x.r.func.unidade || "", ajuda_custo: P.r2(+x.aj.value || 0), descontos: P.r2(+x.de.value || 0), valor_total: valor(x), extra_aplicado: ex[x.r.func.id]?.total || 0,
            ...(old ? {} : { desc_antec: 0, avulso_g: 0, avulso_d: 0 }) } }; });
          await fb.lote(ops); aviso(`${ops.length} recibo(s) gravado(s) na competência ${aqui}.`); await tudo(false); } catch (e) { aviso("Não gravou: " + ctx.msgErro(e), "erro"); bt.disabled = false; } } });
      const atual = () => { ed.forEach(x => { x.tot.textContent = x.r.func ? moeda(valor(x)) : "—"; }); btn.textContent = `💾 Gravar ${pronto().length} recibo(s) na competência ${aqui}`; btn.disabled = !pronto().length; };
      ed.forEach(x => [x.aj, x.de].forEach(i => i.addEventListener("input", atual)));
      pinta(saida, meses.length > 0 && !(meses.length === 1 && meses[0] === aqui) && h("div", { class: "caixa aviso-amarelo" }, `O PDF é de ${meses.join(", ")}, mas a competência escolhida é ${aqui}. Confira antes de gravar.`),
        h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Matrícula (PDF)", "Nome no recibo", "Funcionário no sistema", "Ligado por", "Líquido do recibo", "Ajuda de custo (+)", "Descontos (-)", "Valor total"].map(x => h("th", {}, x)))),
          h("tbody", {}, ed.map(x => h("tr", {}, h("td", {}, x.r.matricula), h("td", {}, x.r.nome), h("td", {}, x.r.func ? x.r.func.nome : "— NÃO ENCONTRADO —"), h("td", {}, x.r.como), h("td", { class: "dir" }, moeda(x.r.liquido)), h("td", {}, x.aj), h("td", {}, x.de), x.tot))))),
        h("div", { class: "barra" }, btn)); atual();
    });
    return h("details", { class: "caixa" }, h("summary", {}, h("b", {}, "📄 Importar recibos do contador (PDF)")),
      h("p", { class: "mudo" }, "Envie o PDF de recibos do contador. O sistema lê nome, CPF e o total líquido e liga cada recibo ao funcionário. A ajuda de custo já vem com bonificação, KM e reembolsos (se houver); descontos começam zerados. Valor total = líquido + ajuda de custo − descontos."), arq, saida);
  }

  // ---------- ajuda de custo por fora ----------
  function abaExtras() {
    const ex = P.extrasMes(D, estado.ano, estado.mes), p = pf(), mine = Object.entries(ex).filter(([k]) => p[k]), c = D.c;
    const pe = escolheFunc(D.fs.filter(f => !f.demissao && f.empresa)), desc = h("input", { placeholder: "Ex.: material de limpeza" }), val = h("input", { type: "number", step: "0.01", min: 0 });
    const rbs = D.reemb.filter(r => r.competencia === c && p[r.func_id]);
    const tab = tabelaSel([{ t: "Nome", f: r => p[r.func_id].nome }, { t: "Descrição", f: r => r.descricao }, { t: "Valor", f: r => moeda(r.valor) }], rbs, { vazio: "Nenhum reembolso nesta competência." });
    const sinc = async (fid = null) => { const up = P.sincronizarExtras(D, estado.ano, estado.mes, fid); await salvaTudo(up); return up.length; };
    return h("div", {}, !P.diasUteisVT(D, estado.ano, estado.mes) && mine.some(([, v]) => v.km_dia) && h("div", { class: "caixa aviso-amarelo" }, "Tem funcionário com KM, mas o VT desta competência ainda não foi gerado (os dias úteis vêm de lá). Gere o VT e volte aqui."),
      h("div", { class: "caixa" }, h("p", { class: "mudo" }, "Entra na coluna Ajuda de custo, não vai para a folha. Bonificação e KM são cadastrados no cadastro do funcionário; KM = km ida e volta × valor do km × dias úteis do VT."),
        mine.length ? h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Nome", "Bonificação fixa", "KM", "Reembolsos", "Total", "Cálculo do KM"].map(x => h("th", {}, x)))),
          h("tbody", {}, mine.map(([k, v]) => h("tr", {}, h("td", {}, p[k].nome), h("td", {}, moeda(v.fixo)), h("td", {}, moeda(v.km)), h("td", {}, moeda(v.reemb)), h("td", {}, moeda(v.total)),
            h("td", {}, v.km_dia && v.dias ? `${v.km_dia} km × ${moeda(v.valor_km)} × ${v.dias} dias` : "")))))) : h("p", { class: "mudo" }, "Ninguém com bonificação, KM ou reembolso nesta competência."),
        h("div", { class: "barra", style: "margin-top:12px" }, h("button", { class: "btn", onclick: async () => { const n = await sinc(); aviso(n ? `Ajuda de custo atualizada em ${n} pessoa(s).` : "Nada para atualizar: a ajuda de custo já está certa."); await tudo(false); } }, "🔄 Atualizar ajuda de custo da lista"))),
      h("div", { class: "caixa" }, h("h3", {}, "Reembolso (funcionário comprou algo para a empresa)"), pe.el, h("div", { class: "grade", style: "margin-top:10px" }, campo("O que foi comprado", desc), campo("Valor (R$)", val)),
        h("div", { class: "barra", style: "margin-top:10px" }, h("button", { class: "btn primario", onclick: async () => {
          const f = pe.valor(); if (!f || !(+val.value > 0)) return aviso("Escolha o funcionário e informe o valor.", "erro");
          await fb.adiciona("reembolsos", { competencia: c, func_id: f.id, descricao: desc.value.trim(), valor: P.r2(+val.value) });
          await carrega(false); await sinc(f.id); aviso(`Reembolso lançado para ${f.nome} (já somado na ajuda de custo, se ela estiver na lista).`); await tudo(false); } }, "Lançar reembolso"))),
      tab.el, rbs.length > 0 && h("div", { class: "barra", style: "margin-top:12px" }, h("button", { class: "btn perigo", onclick: async () => {
        const s = tab.marcados(); if (!s.length) return aviso("Marque o que excluir.", "erro");
        await fb.removeVarios("reembolsos", s.map(r => r.id)); await carrega(false); await sinc(); aviso("Reembolso(s) excluído(s) e ajuda de custo corrigida."); await tudo(false); } }, "🗑 Excluir marcados")));
  }

  // ---------- avulsos ----------
  function abaAvulsos() {
    const p = pf(), c = D.c, pe = escolheFunc(D.fs.filter(f => !f.demissao && f.empresa));
    const desc = h("input", { placeholder: "Ex.: Aluguel, DAS" }), tipo = h("select", {}, h("option", { value: "ganho" }, "Ganho (soma)"), h("option", { value: "desconto" }, "Desconto (subtrai)")),
      val = h("input", { type: "number", step: "0.01", min: 0 }), rec = h("input", { type: "checkbox" });
    const itens = P.avulsosDoMes(D, c).filter(a => p[a.func_id]).sort((a, b) => p[a.func_id].nome.localeCompare(p[b.func_id].nome, "pt-BR"));
    const tab = tabelaSel([{ t: "Nome", f: a => p[a.func_id].nome }, { t: "Descrição", f: a => a.descricao }, { t: "Tipo", f: a => a.tipo === "ganho" ? "Ganho" : "Desconto" }, { t: "Valor", f: a => moeda(a.valor) },
      { t: "Vale", f: a => +a.recorrente ? "Fixo (todo mês)" : "Só este mês" }], itens, { vazio: "Nenhum lançamento avulso nesta competência." });
    const sinc = async () => { await carrega(false); await salvaTudo(P.sincronizarAvulsos(D, estado.ano, estado.mes)); };
    return h("div", {}, h("div", { class: "caixa" }, h("p", { class: "mudo" }, "Para o que não é folha: aluguel, DAS, bonificação… Ganho soma e desconto subtrai na lista de pagamento e no recibo. Fixo repete todo mês até você remover."), pe.el,
      h("div", { class: "grade", style: "margin-top:10px" }, campo("Descrição", desc), campo("Tipo", tipo), campo("Valor (R$)", val)), h("label", { class: "check", style: "margin-top:10px" }, rec, "Repetir todo mês (fixo, até você remover)"),
      h("div", { class: "barra", style: "margin-top:10px" }, h("button", { class: "btn primario", onclick: async () => {
        const f = pe.valor(); if (!f) return aviso("Escolha o funcionário.", "erro");
        if (!desc.value.trim()) return aviso("Informe a descrição (ex.: Aluguel, DAS).", "erro"); if (!(+val.value > 0)) return aviso("Informe um valor maior que zero.", "erro");
        await fb.adiciona("avulsos", { func_id: f.id, descricao: desc.value.trim(), tipo: tipo.value, valor: P.r2(+val.value), recorrente: rec.checked ? 1 : 0, competencia_ini: c, competencia_fim: null });
        await sinc(); aviso("Lançamento adicionado."); await tudo(false); } }, "Adicionar lançamento"))),
      tab.el, itens.length > 0 && h("div", { class: "barra", style: "margin-top:12px" }, h("button", { class: "btn perigo", onclick: async () => {
        const s = tab.marcados(); if (!s.length) return aviso("Marque o que remover.", "erro");
        for (const a of s) { const r = P.encerrarAvulso(a, c); if (r.acao === "encerrar") await fb.salva("avulsos", a.id, { competencia_fim: r.fim }); else await fb.remove("avulsos", a.id); }
        await sinc(); aviso("Removido(s) deste mês em diante."); await tudo(false); } }, "Remover marcados (deste mês em diante)")));
  }

  // ---------- recibos ----------
  function abaRecibos() {
    const empresas = empresasDe(D); empresaRec ||= empresas.includes("SEM REGISTRO") ? "SEM REGISTRO" : empresas[0];
    const sel = h("select", {}, opcoes(empresas, empresaRec, null)); sel.addEventListener("change", () => { empresaRec = sel.value; desenha(); });
    const cfg = k => { try { const v = JSON.parse(D.par[k] ?? "null"); return typeof v === "string" && v ? v : (D.par[k] && typeof D.par[k] === "string" ? D.par[k] : null); } catch { return null; } };
    const e1 = h("input", { value: (typeof D.par.recibo_empresa === "string" && D.par.recibo_empresa) || PADRAO_EMP }), e2 = h("input", { value: (typeof D.par.recibo_endereco === "string" && D.par.recibo_endereco) || PADRAO_END });
    const salvaCfg = async () => { for (const [k, i] of [["recibo_empresa", e1], ["recibo_endereco", e2]]) if (ctx.admin) await fb.salva("parametros", k, { chave: k, valor: JSON.stringify(i.value.trim()) }); };
    const rs = P.dadosRecibos(D, estado.ano, estado.mes, empresaRec);
    return h("div", {}, h("div", { class: "caixa" }, h("p", { class: "mudo" }, "Recibos em Excel, dois por linha: serviços prestados (salário), vale transporte, bonificação/KM/reembolsos, avulsos, menos adiantamento, antecipações e descontos avulsos."),
      h("div", { class: "grade" }, campo("Empresa dos recibos", sel), campo("“Recebi da” (nome da empresa)", e1), campo("Endereço", e2))),
      rs.length ? h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Nome", "Salários", "Descontos", "Total a receber"].map(x => h("th", {}, x)))),
        h("tbody", {}, rs.map(r => h("tr", {}, h("td", {}, r.nome), h("td", {}, moeda(r.total_prov)), h("td", {}, moeda(r.total_desc)), h("td", {}, moeda(r.liquido))))))) : h("p", { class: "mudo" }, "Nenhum funcionário ativo nesta empresa."),
      h("div", { class: "barra", style: "margin-top:12px" }, h("button", { class: "btn primario", onclick: async ev => {
        const bt = ev.currentTarget; bt.disabled = true;
        try { await salvaCfg(); await baixar(await recibosExcel(rs, { ano: estado.ano, mes: estado.mes, empresaTxt: e1.value.trim() || PADRAO_EMP, endereco: e2.value.trim() || PADRAO_END }), `Recibos_${empresaRec.replace(/ /g, "_")}_${estado.ano}-${String(estado.mes).padStart(2, "0")}.xlsx`); }
        catch (e) { aviso(e.message, "erro"); } bt.disabled = false; } }, "⬇ Baixar recibos em Excel")),
      !ctx.admin && h("p", { class: "mudo" }, "Só o administrador grava o nome e o endereço padrão dos recibos."));
  }

  el.append(seletorCompetencia(() => tudo(true)), abas, corpo);
  tudo(true);
}
