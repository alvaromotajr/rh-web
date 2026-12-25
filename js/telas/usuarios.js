import { h, campo, opcoes, aviso, janela, ordena } from "../util.js";
import * as fb from "../fb.js";
import * as dados from "../dados.js";

const PERMS = [["lista", "Ver funcionários"], ["editar", "Criar e editar funcionários"], ["cadastros", "Cadastros (cargos, empresas, unidades, turnos)"],
  ["faltas", "Faltas"], ["he", "Horas extras"], ["ferias", "Férias"], ["atestados", "Atestados (dados de saúde)"], ["vt", "Vale transporte"], ["vr", "Vale refeição"],
  ["folha", "Folha de pagamento (exige “ver salário”)"], ["adiant", "Adiantamento (exige “ver salário”)"], ["pagto", "Pagamento de salário e recibos (exige “ver salário”)"], ["antec", "Antecipações (exige “ver salário”)"],
  ["avaliacao", "Avaliação mensal (só nas unidades do usuário)"], ["plr", "PLR do semestre (exige “ver salário”)"], ["dec", "13º salário (exige “ver salário”)"], ["afast", "Afastamentos"], ["org", "Organograma"], ["resc", "Simulação de rescisão (exige “ver salário”)"], ["cargo", "Alterar cargo/salário (exige “ver salário”)"], ["banco", "Banco de horas"], ["exp", "Contrato de experiência"], ["rel", "Relatórios"], ["calc", "Calculadora de horas extras"], ["msg", "Mensagens (aniversário, férias)"]];
const PERFIS = { "Consulta (só ver funcionários)": ["lista"], "Unidade (faltas, horas extras e férias)": ["lista", "faltas", "he", "ferias"], "Encarregada (só avaliação mensal)": ["avaliacao"],
  "RH (tudo, menos usuários)": PERMS.map(p => p[0]), "Personalizado": null };

export async function render(el, ctx) {
  el.append(h("h2", {}, "Usuários"));
  const [us, cad] = await Promise.all([fb.lista("usuarios"), dados.cadastros()]);
  const unidades = cad.unidades.map(u => u.nome);

  el.append(h("div", { class: "caixa" }, "Para liberar alguém: clique em “Novo usuário”, escolha o que a pessoa pode ver e passe o e-mail e a senha provisória para ela. A pessoa pode trocar a senha em “Esqueci a senha” na tela de entrada."),
    h("div", { class: "barra" }, h("button", { class: "btn primario", onclick: () => form(null) }, "+ Novo usuário")),
    h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Nome", "E-mail", "Tipo", "Unidades", "Vê salário", "Situação"].map(c => h("th", {}, c)))),
      h("tbody", {}, ordena(us, u => u.nome || u.email).map(u => h("tr", { class: "clic", onclick: () => form(u) },
        h("td", {}, u.nome || ""), h("td", {}, u.email), h("td", {}, u.papel === "admin" ? "Administrador" : "Usuário"),
        h("td", {}, u.papel === "admin" ? "Todas" : (u.unidades?.length ? u.unidades.join(", ") : "Todas")),
        h("td", {}, u.papel === "admin" || u.ver_salario ? "Sim" : "Não"),
        h("td", {}, h("span", { class: "etq" + (u.ativo === false ? " off" : "") }, u.ativo === false ? "Desativado" : "Ativo"))))))));

  function form(u) {
    const novo = !u, eu_mesmo = u && u.id === ctx.eu.uid;
    const nome = h("input", { value: u?.nome || "" }), email = h("input", { type: "email", value: u?.email || "", disabled: !novo });
    const senha = h("input", { type: "text", placeholder: "mínimo 8 caracteres", autocomplete: "off" });
    const papel = h("select", { disabled: eu_mesmo }, h("option", { value: "usuario", selected: u?.papel !== "admin" }, "Usuário"), h("option", { value: "admin", selected: u?.papel === "admin" }, "Administrador (vê e faz tudo)"));
    const perms = Object.fromEntries(PERMS.map(([k]) => [k, h("input", { type: "checkbox", checked: (u?.permissoes || []).includes(k) })]));
    const perfil = h("select", {}, Object.keys(PERFIS).map(p => h("option", {}, p)));
    perfil.addEventListener("change", () => { const l = PERFIS[perfil.value]; if (l) PERMS.forEach(([k]) => perms[k].checked = l.includes(k)); });
    perfil.value = "Personalizado";
    const unis = Object.fromEntries(unidades.map(n => [n, h("input", { type: "checkbox", checked: (u?.unidades || []).includes(n) })]));
    const verSal = h("input", { type: "checkbox", checked: !!u?.ver_salario });
    const ativoCk = h("input", { type: "checkbox", checked: u ? u.ativo !== false : true, disabled: eu_mesmo });
    const corpo = h("div", { class: "grade" },
      campo("Nome", nome), campo("E-mail (é o login)", email), novo && campo("Senha provisória", senha), campo("Tipo", papel),
      h("fieldset", { class: "larga" }, h("legend", {}, "O que pode usar (se for “Usuário”)"), campo("Perfil pronto", perfil),
        PERMS.map(([k, r]) => h("label", { class: "check" }, perms[k], r))),
      h("fieldset", { class: "larga" }, h("legend", {}, "Unidades que pode ver (nenhuma marcada = todas)"), h("div", { class: "grade" }, unidades.map(n => h("label", { class: "check" }, unis[n], n)))),
      h("label", { class: "check larga" }, verSal, "Pode ver e alterar salários"),
      h("label", { class: "check larga" }, ativoCk, "Usuário ativo"),
      !novo && h("button", { class: "btn larga", onclick: async () => { try { await fb.recuperarSenha(u.email); aviso("E-mail de nova senha enviado."); } catch (e) { aviso(ctx.msgErro(e), "erro"); } } }, "Enviar e-mail para criar nova senha"));
    janela(novo ? "Novo usuário" : u.nome || u.email, corpo, [{ texto: "Cancelar" }, { texto: "Salvar", tipo: "primario", onclick: async () => {
      const mail = email.value.trim().toLowerCase();
      if (!nome.value.trim() || !mail) { aviso("Preencha nome e e-mail.", "erro"); return false; }
      if (novo && senha.value.length < 8) { aviso("A senha provisória precisa de no mínimo 8 caracteres.", "erro"); return false; }
      const reg = { nome: nome.value.trim(), email: mail, papel: papel.value, ativo: ativoCk.checked, ver_salario: verSal.checked,
        permissoes: PERMS.map(([k]) => k).filter(k => perms[k].checked), unidades: unidades.filter(n => unis[n].checked) };
      try {
        const uid = novo ? await fb.criarLogin(mail, senha.value) : u.id;
        await fb.salva("usuarios", uid, reg);
        aviso(novo ? "Usuário criado." : "Salvo.");
        el.replaceChildren(); render(el, ctx);
      } catch (e) { aviso(e?.code === "auth/email-already-in-use" ? "Este e-mail já tem login. Use “Esqueci a senha” ou outro e-mail." : "Não salvou: " + ctx.msgErro(e), "erro"); return false; }
    } }], true);
  }
}
