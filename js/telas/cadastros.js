import { h, campo, opcoes, aviso, janela, confirma, idDe, ordena } from "../util.js";
import * as fb from "../fb.js";
import * as dados from "../dados.js";

// Cada lista: coleção, campos (chave = identifica o item e não muda), e como saber se está em uso.
const TIPOS = [
  { id: "cargos", titulo: "Cargos", campos: [{ k: "nome", r: "Cargo", chave: true }, { k: "funcao", r: "Função" }, { k: "cbo", r: "CBO" }, { k: "setor", r: "Setor" }],
    uso: (x, fs) => fs.some(f => f.cargo === x.nome) },
  { id: "empresas", titulo: "Empresas", campos: [{ k: "nome", r: "Nome", chave: true }, { k: "razao_social", r: "Razão social" }, { k: "cnpj", r: "CNPJ" }],
    uso: (x, fs) => fs.some(f => f.empresa === x.nome) },
  { id: "unidades", titulo: "Unidades", campos: [{ k: "nome", r: "Unidade", chave: true }],
    uso: (x, fs, c) => fs.some(f => f.unidade === x.nome) || c.turnos.some(t => t.unidade === x.nome) },
  { id: "turnos", titulo: "Turnos", campos: [{ k: "unidade", r: "Unidade", chave: true, lista: "unidades" }, { k: "nome", r: "Turno", chave: true }],
    uso: (x, fs) => fs.some(f => f.unidade === x.unidade && f.turno === x.nome) },
];

export async function render(el, ctx) {
  let atual = "cargos";
  const area = h("div");
  el.append(h("h2", {}, "Cadastros"), area);

  async function mostra() {
    const [c, fs] = await Promise.all([
      Promise.all(TIPOS.map(t => fb.lista(t.id))).then(r => Object.fromEntries(TIPOS.map((t, i) => [t.id, ordena(r[i], x => (x.unidade || "") + "|" + x.nome)]))),
      dados.funcionarios(ctx),
    ]);
    const T = TIPOS.find(t => t.id === atual);
    const itens = c[T.id];
    const abas = h("div", { class: "abas" }, TIPOS.map(t => h("button", { class: t.id === atual ? "ativo" : "", onclick: () => { atual = t.id; mostra(); } }, t.titulo)));
    const tabela = h("div", { class: "tabela-rolagem" }, h("table", {},
      h("thead", {}, h("tr", {}, T.campos.map(cp => h("th", {}, cp.r)), h("th", {}, ""))),
      h("tbody", {}, itens.map(x => h("tr", {}, T.campos.map(cp => h("td", {}, x[cp.k] || "")),
        h("td", { style: "text-align:right" },
          h("button", { class: "btn", onclick: () => form(T, x, c) }, "Editar"), " ",
          h("button", { class: "btn perigo", onclick: () => apaga(T, x, fs, c) }, "Remover")))))));
    area.replaceChildren(abas, h("div", { class: "barra" }, h("button", { class: "btn primario", onclick: () => form(T, null, c) }, "+ Adicionar"),
      h("span", { class: "mudo" }, itens.length + " item(ns)")), tabela);
  }

  function form(T, x, c) {
    const novo = !x;
    const ent = {};
    const corpo = h("div", { class: "grade" }, T.campos.map(cp => {
      ent[cp.k] = cp.lista
        ? h("select", { disabled: !novo && cp.chave }, opcoes(c[cp.lista].map(u => u.nome), x?.[cp.k], "Escolha…"))
        : h("input", { value: x?.[cp.k] ?? "", disabled: !novo && cp.chave });
      return campo(cp.r + (cp.chave ? " *" : ""), ent[cp.k], !novo && cp.chave ? "Não dá para mudar. Se errou, crie outro e remova este." : null);
    }));
    janela((novo ? "Adicionar — " : "Editar — ") + T.titulo, corpo, [{ texto: "Cancelar" }, { texto: "Salvar", tipo: "primario", onclick: async () => {
      const d = Object.fromEntries(T.campos.map(cp => [cp.k, ent[cp.k].value.trim()]));
      const falta = T.campos.filter(cp => cp.chave && !d[cp.k]);
      if (falta.length) { aviso("Preencha: " + falta.map(f => f.r).join(", "), "erro"); return false; }
      const id = idDe(T.campos.filter(cp => cp.chave).map(cp => d[cp.k]).join("|"));
      if (novo && c[T.id].some(i => i.id === id)) { aviso("Este item já existe.", "erro"); return false; }
      try { await fb.salva(T.id, id, d); aviso("Salvo."); mostra(); } catch (e) { aviso("Não salvou: " + ctx.msgErro(e), "erro"); return false; }
    } }]);
  }

  async function apaga(T, x, fs, c) {
    if (T.uso(x, fs, c)) { aviso("Está em uso (funcionários ou turnos). Não dá para remover.", "erro"); return; }
    if (!(await confirma(`Remover “${x.nome}” de ${T.titulo}?`, "Remover"))) return;
    try { await fb.remove(T.id, x.id); aviso("Removido."); mostra(); } catch (e) { aviso("Não removeu: " + ctx.msgErro(e), "erro"); }
  }
  mostra();
}
