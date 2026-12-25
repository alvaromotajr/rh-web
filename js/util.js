// Funções de apoio: montar tela, avisos, janelas, CPF, datas.
export function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  let valor;
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "value") valor = v;
    else if (["checked", "disabled", "selected", "readOnly"].includes(k)) e[k] = !!v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  if (valor !== undefined) e.value = valor;   // depois das opções, para o select funcionar
  return e;
}

export const semAcento = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const idDe = s => String(s).trim().replace(/[\/\\#?\[\]]/g, "-");
export const br = iso => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso)) ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : (iso || "");
export const moeda = n => (n == null || n === "") ? "" : Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const num = s => { if (s == null || s === "") return null; const n = Number(String(s).replace(/\./g, "").replace(",", ".")); return isNaN(n) ? null : n; };
export const ordena = (arr, f) => [...arr].sort((a, b) => String(f(a) ?? "").localeCompare(String(f(b) ?? ""), "pt-BR", { sensitivity: "base" }));

export function cpfValido(s) {
  const d = String(s || "").replace(/\D/g, "");
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  for (const n of [9, 10]) {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    if (((soma * 10) % 11) % 10 !== Number(d[n])) return false;
  }
  return true;
}
export const fmtCpf = s => { const d = String(s || "").replace(/\D/g, ""); return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : s; };

export function aviso(msg, tipo = "ok") {
  const el = h("div", { class: "aviso " + tipo }, msg);
  document.getElementById("avisos").append(el);
  setTimeout(() => el.remove(), tipo === "erro" ? 7000 : 3500);
}

// Janela. corpo: Node. botoes: [{texto, tipo:'primario'|'', onclick}] — onclick pode devolver false para não fechar.
export function janela(titulo, corpo, botoes = [], larga = false, aoFechar = null) {
  const fundo = h("div", { class: "fundo" });
  const fechar = () => { fundo.remove(); aoFechar?.(); };
  const rodape = h("div", { class: "janela-rodape" }, botoes.map(b =>
    h("button", { class: "btn " + (b.tipo || ""), onclick: async ev => {
      const bt = ev.currentTarget; bt.disabled = true;
      try { if ((await b.onclick?.()) !== false) fechar(); } finally { bt.disabled = false; }
    } }, b.texto)));
  fundo.append(h("div", { class: "janela" + (larga ? " larga" : "") },
    h("div", { class: "janela-topo" }, h("h3", {}, titulo), h("button", { class: "fechar", onclick: fechar, "aria-label": "Fechar" }, "×")),
    h("div", { class: "janela-corpo" }, corpo), rodape));
  document.body.append(fundo);
  return { fechar };
}

export const confirma = (msg, sim = "Confirmar") => new Promise(res => {
  let ok = false;
  janela("Confirmação", h("p", {}, msg), [
    { texto: "Cancelar" },
    { texto: sim, tipo: "primario", onclick: () => { ok = true; } }], false, () => res(ok));
});

export const campo = (rotulo, input, dica) => h("label", { class: "campo" }, h("span", {}, rotulo), input, dica && h("small", {}, dica));
export const opcoes = (lista, atual, vazio = "") => [vazio !== null && h("option", { value: "" }, vazio), ...lista.map(o => h("option", { value: o, selected: o === atual }, o))];
export const erroTexto = e => (e && e.message) ? e.message : String(e);

// Troca o conteúdo de um elemento aceitando listas e ignorando false/null/0 (evita aparecer "false" na tela).
export const pinta = (el, ...k) => el.replaceChildren(...k.flat(Infinity).filter(Boolean));

// Campo de horas: ao sair, 845 vira 08:45.
export const mascaraHora = inp => { inp.addEventListener("blur", () => { const d = inp.value.replace(/\D/g, ""); if (/^\d{3,4}$/.test(d)) { const p = d.padStart(4, "0"); inp.value = p.slice(0, 2) + ":" + p.slice(2); } }); return inp; };
