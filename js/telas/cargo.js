import { h, campo, opcoes, aviso, confirma, moeda, pinta, num } from "../util.js";
import * as fb from "../fb.js";
import * as dados from "../dados.js";
import * as V from "../verbas.js";
import { escolheFunc } from "../ui.js";
import { brData as br, hojeISO } from "../regras.js";

export async function render(el, ctx) {
  el.append(h("h2", {}, "Alterar cargo / salário"));
  if (!ctx.verSalario) { el.append(h("div", { class: "caixa erro" }, "Esta tela mostra salários. Peça ao administrador a permissão “pode ver salário”.")); return; }
  const [fs0, cad] = await Promise.all([dados.funcionariosComSalario(ctx), dados.cadastros()]);
  let fs = fs0, hist = [];
  const abas = h("div", { class: "abas" }), corpo = h("div"); let aba = "alt";
  const recarrega = async () => { fs = await dados.funcionariosComSalario(ctx); hist = await fb.lista("historico_salarial").catch(() => []); };
  const porId = () => Object.fromEntries(fs.map(f => [f.id, f]));
  // grava a mudança no cadastro + registro no histórico (id do histórico novo = seq = agora)
  const opsAlterar = (f, cargoNovo, salNovo, motivo, lote) => {
    const seq = Date.now() + Math.floor(Math.random() * 1000), id = fb.novoId("historico_salarial");
    return [{ col: "sigiloso", id: f.id, dados: { salario: salNovo, bonif_fixa: f.bonif_fixa ?? 0 } },
      ...(cargoNovo !== f.cargo ? [{ col: "funcionarios", id: f.id, dados: { cargo: cargoNovo }, mescla: true }] : []),
      { col: "historico_salarial", id, dados: { func_id: f.id, unidade: f.unidade || "", data: hojeISO(), cargo_ant: f.cargo || "", cargo_novo: cargoNovo, salario_ant: f.salario, salario_novo: salNovo, motivo, usuario: ctx.eu.nome, lote: lote || null, desfeita_em: null, desfeita_por: null, seq } }];
  };
  const tab = (cols, linhas) => h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, cols.map(c => h("th", {}, c)))), h("tbody", {}, linhas)));

  function alterar() {
    const pessoa = escolheFunc(fs.filter(dados.ativo), "Funcionário", () => mostra()), info = h("div"), form = h("div");
    const mostra = () => {
      const f = pessoa.valor(); if (!f) return pinta(info, null), pinta(form, null);
      pinta(info, h("div", { class: "caixa" }, `Atual: ${f.cargo || ""} • ${moeda(f.salario || 0)}`));
      const o = h("select", {}, ["Apenas cargo", "Apenas salário", "Cargo e salário"].map(x => h("option", {}, x))), mot = h("select", {}, opcoes(V.MOTIVOS, "", null)), cg = h("select", {}, opcoes(cad.cargos.map(c => c.nome), "", "Selecione")), sal = h("input", { value: String(f.salario || "").replace(".", ",") });
      const cCg = campo("Novo cargo", cg), cSal = campo("Novo salário (R$)", sal), ajusta = () => { cCg.style.display = o.value === "Apenas salário" ? "none" : ""; cSal.style.display = o.value === "Apenas cargo" ? "none" : ""; };
      o.addEventListener("change", ajusta); ajusta();
      pinta(form, h("div", { class: "grade" }, campo("O que será alterado", o), campo("Motivo", mot), cCg, cSal), h("div", { class: "barra" }, h("button", { class: "btn primario", onclick: async ev => {
        const cargoNovo = o.value !== "Apenas salário" ? (cg.value || f.cargo) : f.cargo, salNovo = o.value !== "Apenas cargo" ? (num(sal.value) || f.salario) : f.salario;
        if (cargoNovo === f.cargo && salNovo === f.salario) return aviso("Nada foi alterado.", "erro");
        const bt = ev.currentTarget; bt.disabled = true;
        try { await fb.lote(opsAlterar(f, cargoNovo, salNovo, mot.value)); aviso(`Alteração registrada para ${f.nome}.`); await recarrega(); pessoa.limpa(); mostra(); } catch (e) { aviso("Não salvou: " + ctx.msgErro(e), "erro"); } finally { bt.disabled = false; } } }, "💾 Salvar alteração")));
    };
    return h("div", {}, pessoa.el, info, form);
  }

  function lote() {
    const pct = h("input", { type: "number", min: 0.01, max: 100, step: 0.5, value: 5 }), mot = h("select", {}, opcoes(V.MOTIVOS, "", null)), area = h("div");
    const multi = (lista) => { const cks = lista.map(n => h("input", { type: "checkbox" })); return { el: h("div", { class: "barra", style: "flex-wrap:wrap" }, lista.map((n, i) => h("label", {}, cks[i], " " + n))), val: () => lista.filter((_, i) => cks[i].checked) }; };
    const mc = multi(cad.cargos.map(c => c.nome)), mu = multi(cad.unidades.map(c => c.nome)), me = multi(cad.empresas.map(c => c.nome));
    const previa = () => {
      const p = +pct.value; if (!(p > 0)) return aviso("Informe o percentual.", "erro");
      const l = V.previaReajuste(fs, p, mc.val(), mu.val(), me.val());
      if (!l.length) return pinta(area, h("p", { class: "mudo" }, "Nenhum funcionário ativo combina com os filtros."));
      const antes = l.reduce((s, x) => s + x.salario_atual, 0), depois = l.reduce((s, x) => s + x.salario_novo, 0), ok = h("input", { type: "checkbox" });
      pinta(area, h("p", {}, h("b", {}, `${l.length} pessoa(s). `), `Folha antes → depois: ${moeda(antes)} → ${moeda(depois)} • Aumento mensal: ${moeda(depois - antes)}`),
        tab(["Nome", "Cargo", "Unidade", "Empresa", "Salário atual", "Salário novo", "Diferença"], l.map(x => h("tr", {}, [x.nome, x.cargo, x.unidade, x.empresa].map(v => h("td", {}, v || "")), [x.salario_atual, x.salario_novo, x.diferenca].map(v => h("td", { class: "dir" }, moeda(v)))))),
        !(mc.val().length || mu.val().length || me.val().length) && h("div", { class: "caixa aviso-amarelo" }, "Sem filtros: o reajuste vai valer para TODOS os funcionários ativos."),
        h("label", {}, ok, " Confirmo que quero aplicar este reajuste"), h("div", { class: "barra" }, h("button", { class: "btn primario", onclick: async ev => {
          if (!ok.checked) return aviso("Marque a confirmação para aplicar.", "erro");
          const bt = ev.currentTarget, lt = "LOTE-" + new Date().toISOString().replace(/\D/g, "").slice(0, 14), pf = porId(); bt.disabled = true;
          try { const ops = l.flatMap(x => opsAlterar(pf[x.id], pf[x.id].cargo || "", x.salario_novo, mot.value, lt)); await fb.lote(ops); aviso(`Reajuste de ${p}% aplicado a ${l.length} pessoa(s). Lote ${lt}.`); await recarrega(); pinta(area, null); } catch (e) { aviso("Não aplicou: " + ctx.msgErro(e), "erro"); bt.disabled = false; } } }, "Aplicar reajuste")));
    };
    return h("div", {}, h("p", { class: "mudo" }, "Aplica um percentual ao salário de todos os ativos que combinarem com os filtros. Filtro vazio = todos. Antes de aplicar, você vê a prévia de cada pessoa."),
      h("div", { class: "grade" }, campo("Percentual de reajuste (%)", pct), campo("Motivo", mot)), h("b", {}, "Cargos"), mc.el, h("b", {}, "Unidades"), mu.el, h("b", {}, "Empresas"), me.el,
      h("div", { class: "barra" }, h("button", { class: "btn", onclick: previa }, "Ver prévia")), area);
  }

  function historico() {
    if (!hist.length) return h("p", { class: "mudo" }, "Nenhuma alteração registrada ainda.");
    const pf = porId(), h2 = [...hist].sort((a, b) => Number(b.seq ?? 0) - Number(a.seq ?? 0)), atual = id => pf[id] ? { cargo: pf[id].cargo, salario: pf[id].salario } : null;
    const pode = x => V.podeDesfazer(hist, x.id, atual);
    const desfaz = async x => {
      if (!(await confirma("Confirma desfazer? O cargo e o salário voltam ao que eram antes desta alteração.", "Sim, desfazer"))) return;
      const [ok, msg] = pode(x); if (!ok) return aviso(msg, "erro");
      const f = pf[x.func_id];
      try { await fb.lote([{ col: "sigiloso", id: x.func_id, dados: { salario: x.salario_ant, bonif_fixa: f.bonif_fixa ?? 0 } }, { col: "funcionarios", id: x.func_id, dados: { cargo: x.cargo_ant }, mescla: true },
        { col: "historico_salarial", id: x.id, dados: { desfeita_em: hojeISO(), desfeita_por: ctx.eu.nome }, mescla: true }]); aviso("Alteração desfeita."); await recarrega(); troca(); } catch (e) { aviso("Não desfez: " + ctx.msgErro(e), "erro"); }
    };
    const lotes = {}; hist.filter(x => x.lote).forEach(x => { (lotes[x.lote] ||= []).push(x); });
    const desfazLote = async (lt, itens) => {
      if (!(await confirma("Desfazer o lote inteiro? Quem já teve outra alteração depois dele não será desfeito.", "Sim, desfazer o lote"))) return;
      let ok = 0, pul = 0; await recarrega();
      for (const x of [...itens].sort((a, b) => Number(b.seq) - Number(a.seq))) { const p = porId(), a = hist.find(y => y.id === x.id); if (a.desfeita_em) continue; const [pd] = V.podeDesfazer(hist, x.id, id => (p[id] ? { cargo: p[id].cargo, salario: p[id].salario } : null));
        if (!pd) { pul++; continue; } const f = p[x.func_id];
        await fb.lote([{ col: "sigiloso", id: x.func_id, dados: { salario: x.salario_ant, bonif_fixa: f.bonif_fixa ?? 0 } }, { col: "funcionarios", id: x.func_id, dados: { cargo: x.cargo_ant }, mescla: true }, { col: "historico_salarial", id: x.id, dados: { desfeita_em: hojeISO(), desfeita_por: ctx.eu.nome }, mescla: true }]);
        a.desfeita_em = hojeISO(); fs = await dados.funcionariosComSalario(ctx); ok++; }
      aviso(`${ok} alteração(ões) desfeita(s).` + (pul ? ` ${pul} não puderam ser desfeitas.` : "")); await recarrega(); troca();
    };
    return h("div", {}, tab(["Data", "Nome", "Cargo antes", "Cargo novo", "Salário antes", "Salário novo", "Motivo", "Por", "Lote", "Situação", ""], h2.map(x => h("tr", {}, h("td", {}, br(x.data)), h("td", {}, pf[x.func_id]?.nome || x.func_id), h("td", {}, x.cargo_ant), h("td", {}, x.cargo_novo), h("td", { class: "dir" }, moeda(x.salario_ant)), h("td", { class: "dir" }, moeda(x.salario_novo)),
        h("td", {}, x.motivo), h("td", {}, x.usuario), h("td", {}, x.lote || ""), h("td", {}, x.desfeita_em ? `desfeita por ${x.desfeita_por} em ${br(x.desfeita_em)}` : "válida"),
        h("td", {}, pode(x)[0] ? h("button", { class: "btn", onclick: () => desfaz(x) }, "↩ Desfazer") : "")))),
      h("p", { class: "mudo" }, "Só a alteração mais recente de cada pessoa pode ser desfeita. O funcionário volta ao cargo e salário de antes e o registro fica no histórico como desfeito."),
      Object.keys(lotes).sort().reverse().filter(l => lotes[l].some(x => !x.desfeita_em)).map(l => h("div", { class: "barra" }, `${l} • ${lotes[l][0].motivo} • ${lotes[l].filter(x => !x.desfeita_em).length} pessoa(s) • por ${lotes[l][0].usuario}`, h("button", { class: "btn perigo", onclick: () => desfazLote(l, lotes[l]) }, "↩ Desfazer o lote inteiro"))));
  }

  const troca = () => { pinta(abas, [["alt", "Alterar"], ["lote", "Reajuste em lote (dissídio)"], ["his", "Histórico e desfazer"]].map(([k, t]) => h("button", { class: aba === k ? "ativa" : "", onclick: () => { aba = k; troca(); } }, t)));
    pinta(corpo, aba === "alt" ? alterar() : aba === "lote" ? lote() : historico()); };
  el.append(abas, corpo); await recarrega(); troca();
}
