// Peças de tela repetidas nos lançamentos: competência, escolher funcionário, tabela com seleção, avisos.
import { h, campo, opcoes, janela, ordena, semAcento } from "./util.js";
import { MESES } from "./regras.js";
import { rotuloFunc } from "./dados.js";

export const estado = { ano: new Date().getFullYear(), mes: new Date().getMonth() + 1 };   // competência escolhida (vale para todas as telas)

export function seletorCompetencia(aoMudar) {
  const mes = h("select", {}, MESES.map((m, i) => h("option", { value: i + 1, selected: i + 1 === estado.mes }, `${String(i + 1).padStart(2, "0")} - ${m}`)));
  const ano = h("select", {}, [-2, -1, 0, 1].map(d => { const a = new Date().getFullYear() + d; return h("option", { value: a, selected: a === estado.ano }, a); }));
  const muda = () => { estado.mes = +mes.value; estado.ano = +ano.value; aoMudar(); };
  mes.addEventListener("change", muda); ano.addEventListener("change", muda);
  return h("div", { class: "barra" }, campo("Mês de competência", mes), campo("Ano", ano));
}

// Filtro de unidade + busca + escolha do funcionário. lista: funcionários que podem ser escolhidos.
export function escolheFunc(lista, rotulo = "Funcionário", aoEscolher = null) {
  const unis = [...new Set(lista.map(f => f.unidade).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const selUni = h("select", {}, opcoes(unis, "", "Todas"));
  const busca = h("input", { type: "search", placeholder: "digite parte do nome" });
  const sel = h("select", {});
  const monta = () => {
    const q = semAcento(busca.value), atual = sel.value;
    const l = ordena(lista.filter(f => (!selUni.value || f.unidade === selUni.value) && (!q || semAcento(f.nome).includes(q) || String(f.matricula).includes(q))), f => f.nome);
    sel.replaceChildren(h("option", { value: "" }, `Escolha… (${l.length})`), ...l.map(f => h("option", { value: f.id }, rotuloFunc(f))));
    if (l.some(f => f.id === atual)) sel.value = atual;
  };
  [selUni, busca].forEach(e => e.addEventListener("input", monta));
  sel.addEventListener("change", () => aoEscolher?.(valor()));
  const valor = () => lista.find(f => f.id === sel.value) || null;
  monta();
  return { el: h("div", { class: "grade larga" }, campo("Unidade (filtro)", selUni), campo("Buscar", busca), campo(rotulo, sel)), valor,
    escolhe: id => { selUni.value = ""; busca.value = ""; monta(); sel.value = id || ""; aoEscolher?.(valor()); }, limpa: () => { sel.value = ""; } };
}

// Tabela com caixas de seleção. colunas: [{t, f(linha)}]. Devolve {el, marcados()}.
export function tabelaSel(colunas, linhas, { vazio = "Nada por aqui.", aoMudar = () => {}, selecionavel = true } = {}) {
  if (!linhas.length) return { el: h("p", { class: "mudo" }, vazio), marcados: () => [] };
  const caixas = linhas.map(() => h("input", { type: "checkbox" }));
  const todos = h("input", { type: "checkbox", onchange: () => { caixas.forEach(c => c.checked = todos.checked); aoMudar(); } });
  caixas.forEach(c => c.addEventListener("change", aoMudar));
  const el = h("div", { class: "tabela-rolagem" }, h("table", {},
    h("thead", {}, h("tr", {}, selecionavel && h("th", {}, todos), colunas.map(c => h("th", {}, c.t)))),
    h("tbody", {}, linhas.map((l, i) => h("tr", {}, selecionavel && h("td", {}, caixas[i]), colunas.map(c => h("td", {}, c.f(l))))))));
  return { el, marcados: () => linhas.filter((_, i) => caixas[i].checked) };
}

// Mostra os avisos e pergunta se quer registrar mesmo assim. Sem avisos: segue direto.
export function confirmaAvisos(avisos, sim = "Registrar mesmo assim") {
  if (!avisos.length) return Promise.resolve(true);
  return new Promise(res => {
    let ok = false;
    janela("Atenção, confira", h("div", {}, h("ul", {}, avisos.map(a => h("li", {}, a))), h("p", { class: "mudo" }, "Quer registrar mesmo assim?")),
      [{ texto: "Voltar" }, { texto: sim, tipo: "primario", onclick: () => { ok = true; } }], false, () => res(ok));
  });
}
export const filtroTexto = (placeholder = "Filtrar por nome") => h("input", { type: "search", placeholder });
