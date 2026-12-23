import { h, br, moeda, num, semAcento, ordena, cpfValido, fmtCpf, campo, opcoes, aviso, janela, confirma } from "../util.js";
import * as fb from "../fb.js";
import * as dados from "../dados.js";

const PIX = ["CPF", "Celular", "E-mail", "CNPJ", "Chave aleatória"];

export async function render(el, ctx) {
  const [fs, cad, sig] = await Promise.all([
    dados.funcionarios(ctx), dados.cadastros(),
    ctx.verSalario ? fb.lista("sigiloso") : Promise.resolve([]),
  ]);
  const salarios = Object.fromEntries(sig.map(s => [s.id, s]));
  fs.forEach(f => { f._sig = salarios[f.id] || {}; });

  const busca = h("input", { type: "search", placeholder: "Nome, CPF ou matrícula" });
  const selEmp = h("select", {}, opcoes(cad.empresas.map(e => e.nome), "", "Todas"));
  const selUni = h("select", {}, opcoes(cad.unidades.map(e => e.nome), "", "Todas"));
  const selSit = h("select", {}, ["Ativos", "Desligados", "Todos"].map(o => h("option", {}, o)));
  const contagem = h("p", { class: "mudo" });
  const corpo = h("tbody");
  const cols = ["Matrícula", "Nome", "Cargo", "Empresa", "Unidade", "Turno", "Admissão", "Situação", ...(ctx.verSalario ? ["Salário"] : [])];

  function desenha() {
    const q = semAcento(busca.value), qd = busca.value.replace(/\D/g, "");
    const l = ordena(fs.filter(f =>
      (!q || semAcento(f.nome).includes(q) || String(f.matricula).toLowerCase().includes(q) || (qd && String(f.cpf || "").replace(/\D/g, "").includes(qd))) &&
      (!selEmp.value || f.empresa === selEmp.value) && (!selUni.value || f.unidade === selUni.value) &&
      (selSit.value === "Todos" || (selSit.value === "Ativos") === dados.ativo(f))), f => f.nome);
    contagem.textContent = l.length + " funcionário(s)";
    corpo.replaceChildren(...l.map(f => h("tr", { class: "clic", onclick: () => abre(f) },
      h("td", {}, f.matricula), h("td", {}, f.nome), h("td", {}, f.cargo || ""), h("td", {}, f.empresa || ""), h("td", {}, f.unidade || ""),
      h("td", {}, f.turno || ""), h("td", {}, br(f.admissao)), h("td", {}, h("span", { class: "etq" + (dados.ativo(f) ? "" : " off") }, dados.ativo(f) ? "Ativo" : "Desligado")),
      ctx.verSalario && h("td", {}, moeda(f._sig.salario)))));
  }
  [busca, selEmp, selUni, selSit].forEach(c => c.addEventListener("input", desenha));

  el.append(h("h2", {}, "Funcionários"),
    h("div", { class: "barra" }, campo("Buscar", busca), campo("Empresa", selEmp), campo("Unidade", selUni), campo("Situação", selSit),
      ctx.pode("editar") && h("button", { class: "btn primario", onclick: () => abre(null) }, "+ Novo funcionário")),
    contagem, h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, cols.map(c => h("th", {}, c)))), corpo)));
  desenha();

  function abre(f) {
    const novo = !f, editavel = ctx.pode("editar");
    const v = f || {};
    const s = (f && f._sig) || {};
    const inp = (k, tipo = "text", extra = {}) => h("input", { type: tipo, value: v[k] ?? "", disabled: !editavel, ...extra });
    const f_ = {
      nome: inp("nome"), cpf: inp("cpf", "text", { placeholder: "000.000.000-00", inputmode: "numeric" }), rg: inp("rg"),
      data_nasc: inp("data_nasc", "date"), telefone: inp("telefone", "tel"), email: inp("email", "email"),
      rua: inp("rua"), bairro: inp("bairro"), cep: inp("cep"), cidade: inp("cidade"),
      matricula: inp("matricula"), admissao: inp("admissao", "date"), custo_vt_diario: inp("custo_vt_diario", "number", { step: "0.01", value: v.custo_vt_diario ?? "" }),
      demissao: inp("demissao", "date"), motivo: inp("motivo"),
      pix: inp("pix"), km_dia: inp("km_dia", "number", { step: "0.1", value: v.km_dia ?? "" }), valor_km: inp("valor_km", "number", { step: "0.01", value: v.valor_km ?? "" }),
      salario: h("input", { type: "number", step: "0.01", value: s.salario ?? "", disabled: !editavel }),
      bonif_fixa: h("input", { type: "number", step: "0.01", value: s.bonif_fixa ?? "", disabled: !editavel }),
      empresa: h("select", { disabled: !editavel }, opcoes(cad.empresas.map(e => e.nome), v.empresa, "Escolha…")),
      cargo: h("select", { disabled: !editavel }, opcoes(cad.cargos.map(e => e.nome), v.cargo, "Escolha…")),
      unidade: h("select", { disabled: !editavel }, opcoes(cad.unidades.map(e => e.nome), v.unidade, "Escolha…")),
      turno: h("select", { disabled: !editavel }),
      pix_tipo: h("select", { disabled: !editavel }, opcoes(PIX, v.pix_tipo, "—")),
      sem_adiant: h("input", { type: "checkbox", checked: !!v.sem_adiant, disabled: !editavel }),
      sem_vt: h("input", { type: "checkbox", checked: !!v.sem_vt, disabled: !editavel }),
      info: h("textarea", { rows: 3, disabled: !editavel }, v.info || ""),
    };
    const turnos = () => {
      const lista = cad.turnos.filter(t => t.unidade === f_.unidade.value).map(t => t.nome);
      const atual = f_.turno.value || v.turno || "";
      if (atual && !lista.includes(atual) && (!f_.unidade.value || f_.unidade.value === v.unidade)) lista.push(atual);
      f_.turno.replaceChildren(...opcoes(lista, atual, "Escolha…"));
    };
    f_.unidade.addEventListener("change", () => { f_.turno.value = ""; turnos(); });
    turnos();
    f_.cpf.addEventListener("blur", () => { f_.cpf.value = fmtCpf(f_.cpf.value); });

    const C = (r, k, cl = "") => h("div", { class: "campo " + cl }, h("span", {}, r), f_[k]);
    const corpoForm = h("div", {},
      h("fieldset", {}, h("legend", {}, "Dados pessoais"), h("div", { class: "grade" },
        C("Nome completo *", "nome", "larga"), C("CPF *", "cpf"), C("RG", "rg"), C("Nascimento", "data_nasc"), C("Telefone", "telefone"), C("E-mail", "email"))),
      h("fieldset", {}, h("legend", {}, "Endereço"), h("div", { class: "grade" }, C("Rua", "rua"), C("Bairro", "bairro"), C("CEP", "cep"), C("Cidade", "cidade"))),
      h("fieldset", {}, h("legend", {}, "Contrato"), h("div", { class: "grade" },
        C("Empresa *", "empresa"), C("Matrícula *", "matricula"), C("Admissão *", "admissao"), C("Cargo", "cargo"), C("Unidade", "unidade"), C("Turno", "turno"),
        ctx.verSalario && C("Salário (R$)", "salario"), C("Custo do VT por dia (R$)", "custo_vt_diario"), C("Demissão", "demissao"), C("Motivo da demissão", "motivo"))),
      h("fieldset", {}, h("legend", {}, "Pagamento (PIX)"), h("div", { class: "grade" }, C("Tipo da chave", "pix_tipo"), C("Chave", "pix"))),
      h("fieldset", {}, h("legend", {}, "Regras deste funcionário"), h("div", { class: "grade" },
        h("label", { class: "check" }, f_.sem_adiant, "Não recebe adiantamento"), h("label", { class: "check" }, f_.sem_vt, "Não recebe VT"),
        ctx.verSalario && C("Bonificação fixa (R$)", "bonif_fixa"), C("Km por dia", "km_dia"), C("Valor do km (R$)", "valor_km"), C("Informações / observações", "info", "larga"))));

    const salvar = async () => {
      const t = k => (f_[k].value || "").trim();
      const obrig = [["nome", "Nome"], ["cpf", "CPF"], ["empresa", "Empresa"], ["matricula", "Matrícula"], ["admissao", "Admissão"]].filter(([k]) => !t(k)).map(([, r]) => r);
      if (obrig.length) { aviso("Preencha: " + obrig.join(", "), "erro"); return false; }
      if (!cpfValido(t("cpf"))) { aviso("CPF inválido. Confira os números.", "erro"); return false; }
      const cpf = fmtCpf(t("cpf"));
      if (fs.some(o => o.id !== v.id && String(o.cpf).replace(/\D/g, "") === cpf.replace(/\D/g, ""))) { aviso("Já existe funcionário com este CPF.", "erro"); return false; }
      if (fs.some(o => o.id !== v.id && o.empresa === t("empresa") && String(o.matricula).trim() === t("matricula"))) { aviso("Já existe esta matrícula nesta empresa.", "erro"); return false; }
      if (t("demissao") && t("demissao") < t("admissao")) { aviso("A demissão não pode ser antes da admissão.", "erro"); return false; }
      const n = k => num(String(f_[k].value).replace(".", ","));      // campos number já usam ponto
      const reg = {
        nome: t("nome").toUpperCase(), cpf, rg: t("rg"), data_nasc: t("data_nasc") || null, admissao: t("admissao"), cargo: t("cargo"), matricula: t("matricula"),
        rua: t("rua"), bairro: t("bairro"), cep: t("cep"), cidade: t("cidade"), telefone: t("telefone"), email: t("email"),
        pix_tipo: t("pix_tipo") || null, pix: t("pix"), empresa: t("empresa"), unidade: t("unidade"), turno: t("turno"),
        demissao: t("demissao") || null, motivo: t("motivo"), custo_vt_diario: n("custo_vt_diario"),
        sem_adiant: f_.sem_adiant.checked ? 1 : 0, sem_vt: f_.sem_vt.checked ? 1 : 0, info: t("info"), km_dia: n("km_dia"), valor_km: n("valor_km"),
      };
      try {
        const id = novo ? await fb.proximoId() : v.id;
        if (novo) reg.cadastro = new Date().toISOString().slice(0, 10);
        await fb.salva("funcionarios", id, reg);
        if (ctx.verSalario) await fb.salva("sigiloso", id, { salario: n("salario"), bonif_fixa: n("bonif_fixa") });
        aviso(novo ? "Funcionário cadastrado." : "Alterações salvas.");
        el.replaceChildren(); await render(el, ctx);
      } catch (e) { aviso("Não salvou: " + ctx.msgErro(e), "erro"); return false; }
    };
    janela(novo ? "Novo funcionário" : f.nome, corpoForm,
      editavel ? [{ texto: "Cancelar" }, { texto: "Salvar", tipo: "primario", onclick: salvar }] : [{ texto: "Fechar" }], true);
  }
}
