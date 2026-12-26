import { h, aviso, erroTexto } from "./util.js";
import * as fb from "./fb.js";
import { VERSAO } from "./versao.js";

const TELAS = [  // id, rótulo, grupo, permissão ('admin' = só administrador, null = todos)
  { id: "inicio", rotulo: "🏠 Início", grupo: null, perm: null, mod: "./telas/inicio.js" },
  { id: "funcionarios", rotulo: "👥 Funcionários", grupo: "COLABORADORES", perm: "lista", mod: "./telas/funcionarios.js" },
  { id: "faltas", rotulo: "➖ Faltas", grupo: "LANÇAMENTOS DO MÊS", perm: "faltas", mod: "./telas/faltas.js" },
  { id: "he", rotulo: "➕ Horas extras", grupo: "LANÇAMENTOS DO MÊS", perm: "he", mod: "./telas/he.js" },
  { id: "ferias", rotulo: "🏖️ Férias", grupo: "LANÇAMENTOS DO MÊS", perm: "ferias", mod: "./telas/ferias.js" },
  { id: "vt", rotulo: "🚌 Vale transporte", grupo: "LANÇAMENTOS DO MÊS", perm: "vt", mod: "./telas/vt.js" },
  { id: "vr", rotulo: "🍽️ Vale refeição", grupo: "LANÇAMENTOS DO MÊS", perm: "vr", mod: "./telas/vr.js" },
  { id: "folha", rotulo: "🧾 Folha de pagamento", grupo: "PAGAMENTOS", perm: "folha", mod: "./telas/folha.js" },
  { id: "conferencia", rotulo: "🔎 Conferir com o contador", grupo: "PAGAMENTOS", perm: "folha", mod: "./telas/conferencia.js" },
  { id: "adiantamento", rotulo: "💵 Adiantamento", grupo: "PAGAMENTOS", perm: "adiant", mod: "./telas/adiantamento.js" },
  { id: "pagamento", rotulo: "💰 Pagamento de salário", grupo: "PAGAMENTOS", perm: "pagto", mod: "./telas/pagamento.js" },
  { id: "antecipacoes", rotulo: "⏩ Antecipações", grupo: "PAGAMENTOS", perm: "antec", mod: "./telas/antecipacoes.js" },
  { id: "avaliacao", rotulo: "✅ Avaliação mensal", grupo: "LANÇAMENTOS DO MÊS", perm: "avaliacao", mod: "./telas/avaliacao.js" },
  { id: "plr", rotulo: "🏆 PLR do semestre", grupo: "PAGAMENTOS", perm: "plr", mod: "./telas/plr.js" },
  { id: "decimo", rotulo: "🎄 13º salário", grupo: "PAGAMENTOS", perm: "dec", mod: "./telas/decimo.js" },
  { id: "afastamentos", rotulo: "🏥 Afastamentos", grupo: "COLABORADORES", perm: "afast", mod: "./telas/afastamentos.js" },
  { id: "parametros", rotulo: "⚙️ Parâmetros (valores)", grupo: "SISTEMA", perm: "admin", mod: "./telas/parametros.js" },
  { id: "organograma", rotulo: "🧩 Organograma", grupo: "COLABORADORES", perm: "org", mod: "./telas/organograma.js" },
  { id: "mensagens", rotulo: "💬 Mensagens", grupo: "COLABORADORES", perm: "msg", mod: "./telas/mensagens.js" },
  { id: "backup", rotulo: "💾 Backup", grupo: "SISTEMA", perm: "admin", mod: "./telas/backup.js" },
  { id: "rescisao", rotulo: "📄 Simulação de rescisão", grupo: "PAGAMENTOS", perm: "resc", mod: "./telas/rescisao.js" },
  { id: "cargo", rotulo: "💼 Alterar cargo / salário", grupo: "COLABORADORES", perm: "cargo", mod: "./telas/cargo.js" },
  { id: "banco", rotulo: "🏦 Banco de horas", grupo: "LANÇAMENTOS DO MÊS", perm: "banco", mod: "./telas/banco.js" },
  { id: "experiencia", rotulo: "📝 Contrato de experiência", grupo: "COLABORADORES", perm: "exp", mod: "./telas/experiencia.js" },
  { id: "relatorios", rotulo: "📊 Relatórios", grupo: "SISTEMA", perm: "rel", mod: "./telas/relatorios.js" },
  { id: "calculadora", rotulo: "🧮 Calculadora de HE", grupo: "LANÇAMENTOS DO MÊS", perm: "calc", mod: "./telas/calculadora.js" },
  { id: "ajuda", rotulo: "❓ Ajuda", grupo: "SISTEMA", perm: null, mod: "./telas/ajuda.js" },
  { id: "atestados", rotulo: "🩺 Atestados", grupo: "COLABORADORES", perm: "atestados", mod: "./telas/atestados.js" },
  { id: "cadastros", rotulo: "📋 Cadastros (listas)", grupo: "SISTEMA", perm: "cadastros", mod: "./telas/cadastros.js" },
  { id: "usuarios", rotulo: "🔑 Usuários", grupo: "SISTEMA", perm: "admin", mod: "./telas/usuarios.js" },
  { id: "importar", rotulo: "📥 Importar dados", grupo: "SISTEMA", perm: "admin", mod: "./telas/importar.js" },
];

const raiz = document.getElementById("raiz");
let eu = null;

const MSG_LOGIN = {
  "auth/invalid-credential": "E-mail ou senha incorretos.", "auth/wrong-password": "E-mail ou senha incorretos.",
  "auth/user-not-found": "E-mail ou senha incorretos.", "auth/invalid-email": "E-mail inválido.",
  "auth/too-many-requests": "Muitas tentativas. Espere alguns minutos e tente de novo.",
  "auth/network-request-failed": "Sem conexão com a internet.", "auth/user-disabled": "Este usuário está desativado.",
};
export const msgErro = e => MSG_LOGIN[e?.code] || (e?.code === "permission-denied" ? "Sem permissão para esta ação." : erroTexto(e));

function telaAviso(titulo, texto, botao) {
  raiz.replaceChildren(h("div", { class: "login" }, h("div", { class: "cartao-login" },
    h("h1", {}, "Sistema Departamento Pessoal"), h("h2", {}, titulo), h("p", { class: "mudo" }, texto), botao)));
}

function telaLogin() {
  const email = h("input", { type: "email", placeholder: "seu e-mail", autocomplete: "username", required: true });
  const senha = h("input", { type: "password", placeholder: "senha", autocomplete: "current-password", required: true });
  const erro = h("p", { class: "erro-texto" });
  const entrar = async ev => {
    ev?.preventDefault(); erro.textContent = "";
    try { await fb.entrar(email.value.trim(), senha.value); } catch (e) { erro.textContent = msgErro(e); }
  };
  const esqueci = async () => {
    if (!email.value.trim()) { erro.textContent = "Digite seu e-mail e clique de novo em “Esqueci a senha”."; return; }
    try { await fb.recuperarSenha(email.value.trim()); aviso("Enviamos um e-mail para criar uma nova senha."); } catch (e) { erro.textContent = msgErro(e); }
  };
  raiz.replaceChildren(h("div", { class: "login" }, h("form", { class: "cartao-login", onsubmit: entrar },
    h("h1", {}, "Sistema Departamento Pessoal"), h("h2", {}, "Entrar"), email, senha, erro,
    h("button", { class: "btn primario cheio", type: "submit" }, "Entrar"),
    h("button", { class: "link", type: "button", onclick: esqueci }, "Esqueci a senha"))));
}

async function carregaPerfil(user) {
  let p = await fb.pega("usuarios", user.uid);
  if (!p) {   // primeiro acesso do administrador: as regras só deixam isto o e-mail dele
    try {
      await fb.salva("usuarios", user.uid, { email: user.email, nome: user.email, papel: "admin", permissoes: [], unidades: [], ver_salario: true, ativo: true });
      p = await fb.pega("usuarios", user.uid);
    } catch { return null; }
  }
  if (!p || p.ativo === false) return null;
  return { uid: user.uid, email: user.email, nome: p.nome || user.email, papel: p.papel || "usuario",
    permissoes: p.permissoes || [], unidades: p.unidades || [], ver_salario: !!p.ver_salario };
}

const admin = () => eu?.papel === "admin";
const pode = perm => perm == null || admin() || (perm !== "admin" && eu.permissoes.includes(perm));
const verSalario = () => admin() || eu.ver_salario;
const ctx = () => ({ eu, admin: admin(), pode, verSalario: verSalario(), msgErro });

function menu(atual) {
  const itens = TELAS.filter(t => pode(t.perm));
  const grupos = [...new Set(itens.map(t => t.grupo))];
  return h("nav", { class: "menu" }, grupos.map(g => [
    g && h("div", { class: "menu-grupo" }, g),
    itens.filter(t => t.grupo === g).map(t => h("a", { href: "#/" + t.id, class: t.id === atual ? "ativo" : "" }, t.rotulo))]));
}

// Mostra a versão que está rodando e avisa se existe uma mais nova publicada (versao.json).
function caixaVersao() {
  const el = h("div", { class: "versao" }, "Versão " + VERSAO);
  fetch("versao.json?t=" + Date.now(), { cache: "no-store" }).then(r => r.json()).then(j => {
    if (j.versao && j.versao !== VERSAO) { el.className = "versao velha"; el.textContent = `Versão ${VERSAO}. Há uma versão nova (${j.versao}). Aperte Ctrl+F5 para atualizar.`; }
    else el.textContent = `Versão ${VERSAO} ✓ atualizada`;
  }).catch(() => {});
  return el;
}

async function mostraTela() {
  const id = (location.hash.replace(/^#\//, "") || "inicio");
  const tela = TELAS.find(t => t.id === id && pode(t.perm)) || TELAS[0];
  const conteudo = h("main", { class: "conteudo" }, h("p", { class: "mudo" }, "Carregando…"));
  const lado = h("aside", { class: "lado", id: "lado" },
    h("div", { class: "marca" }, "👥 Departamento Pessoal"), menu(tela.id),
    h("div", { class: "lado-rodape" }, h("div", { class: "quem" }, eu.nome), caixaVersao(), h("button", { class: "btn sair", onclick: () => fb.sair() }, "Sair")));
  const topo = h("header", { class: "topo-mobile" }, h("button", { class: "hamb", onclick: () => lado.classList.toggle("aberto"), "aria-label": "Menu" }, "☰"), h("span", {}, "Departamento Pessoal"));
  lado.addEventListener("click", e => { if (e.target.closest("a")) lado.classList.remove("aberto"); });
  raiz.replaceChildren(h("div", { class: "layout" }, lado, h("div", { class: "area" }, topo, conteudo)));
  try {
    const m = await import(tela.mod);
    conteudo.replaceChildren();
    await m.render(conteudo, ctx());
  } catch (e) {
    console.error(e);
    conteudo.replaceChildren(h("div", { class: "caixa erro" }, "Não consegui abrir esta tela: " + msgErro(e)));
  }
}

async function iniciar() {
  if (!fb.configurado()) {
    telaAviso("Falta configurar", "Abra o arquivo js/config.js e cole os dados do seu projeto Firebase (veja o GUIA.md, passo 3).");
    return;
  }
  fb.observaLogin(async user => {
    if (!user) { eu = null; telaLogin(); return; }
    raiz.replaceChildren(h("div", { class: "login" }, h("p", { class: "mudo" }, "Entrando…")));
    try { eu = await carregaPerfil(user); } catch (e) { eu = null; console.error(e); }
    if (!eu) { telaAviso("Sem acesso", "Seu login existe, mas ainda não foi liberado. Peça ao administrador para liberar o seu usuário.", h("button", { class: "btn", onclick: () => fb.sair() }, "Sair")); return; }
    mostraTela();
  });
  window.addEventListener("hashchange", () => { if (eu) mostraTela(); });
}
iniciar();
