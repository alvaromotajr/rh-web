import { h, campo, opcoes, aviso, moeda, pinta, idDe, num } from "../util.js";
import * as fb from "../fb.js";
import * as dados from "../dados.js";
import * as V from "../verbas.js";
import { escolheFunc } from "../ui.js";
import { tabelaExcel, cestaExcel, lifecardExcel, baixar } from "../excel.js";
import { brData as br, hojeISO, addDias } from "../regras.js";

const tab = (cols, linhas) => h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, cols.map(c => h("th", {}, c)))), h("tbody", {}, linhas)));
const tr = (...c) => h("tr", {}, c.map(x => h("td", {}, x ?? "")));
const botao = (txt, fn) => h("button", { class: "btn", onclick: fn }, txt);
const baixaBlob = (bytes, nome, tipo) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([bytes], { type: tipo })); a.download = nome; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
const cp1252 = txt => { const b = new Uint8Array(txt.length); for (let i = 0; i < txt.length; i++) { const c = txt.charCodeAt(i); b[i] = c < 256 ? c : 63; } return b; };

export async function render(el, ctx) {
  el.append(h("h2", {}, "Relatórios"));
  const [fs, par, afast] = await Promise.all([dados.funcionariosComSalario(ctx), dados.parametros(), dados.consulta("afastamentos", ctx).catch(() => [])]);
  const ativos = fs.filter(dados.ativo), abas = h("div", { class: "abas" }), corpo = h("div"); let aba = "natal";
  const ABAS = [["natal", "Cesta de Natal", natal], ["dayoff", "Day off", dayoff], ["fonseca", "Fonseca", fonseca], ["lifecard", "Lifecard", lifecard]];
  const troca = async () => { pinta(abas, ABAS.map(([k, t]) => h("button", { class: aba === k ? "ativa" : "", onclick: () => { aba = k; troca(); } }, t))); pinta(corpo, h("p", { class: "mudo" }, "Carregando…")); pinta(corpo, await ABAS.find(a => a[0] === aba)[2]()); };
  el.append(abas, corpo); troca();

  function natal() {
    const ano = new Date().getFullYear(), { linhas, cont } = V.cestaNatal(ativos, ano);
    if (!linhas.length) return h("p", { class: "mudo" }, "Nenhum funcionário ativo.");
    const valor = h("input", { placeholder: "Ex.: 167,00" }), saida = h("div");
    const avos = linhas.map(l => h("input", { type: "number", min: 0, max: 12, step: 1, value: l.AVOS ?? 0, style: "width:60px" }));
    const calc = () => {
      const v = num(valor.value) || 0, vals = linhas.map((l, i) => V.valorCesta(v, +avos[i].value || 0)), total = vals.reduce((a, b) => a + b, 0);
      const sem = linhas.filter(l => !l["ADMISSÃO"]).map(l => l["NOME COMPLETO"]);
      pinta(saida, sem.length > 0 && h("div", { class: "caixa aviso-amarelo" }, "Sem data de admissão (avos zerados, corrija na tabela): " + sem.join(", ")),
        v > 0 && h("p", {}, h("b", {}, "Valor por avo: "), moeda(v / 12), "  •  ", h("b", {}, "Total a pagar: "), moeda(total)),
        tab(["Nome", "Unidade", "Admissão", "Avos", "Valor a receber"], linhas.map((l, i) => h("tr", {}, h("td", {}, l["NOME COMPLETO"]), h("td", {}, l.UNIDADE), h("td", {}, br(l["ADMISSÃO"])), h("td", {}, avos[i]), h("td", { class: "dir" }, v > 0 ? moeda(vals[i]) : "")))),
        h("h3", {}, "Quantidade por unidade"), tab(["Unidade", "Quantidade"], Object.entries(cont).map(([u, q]) => tr(u, q))),
        botao("⬇ Baixar Excel da cesta de natal", async () => baixar(await cestaExcel(linhas.map((l, i) => ({ ...l, AVOS: +avos[i].value || 0 })), cont, v), "Cesta_de_Natal.xlsx")));
    };
    valor.addEventListener("input", calc); avos.forEach(a => a.addEventListener("input", calc)); calc();
    return h("div", {}, campo("Valor da cesta (R$)", valor, "O sistema divide por 12 e multiplica pelos avos de cada funcionário (como no 13º)."),
      h("p", { class: "mudo" }, `Avos de ${ano}: quem entrou antes do ano tem 12; quem entrou no ano conta os meses até dezembro (o mês de entrada conta se trabalhou 15 dias ou mais). Dá para corrigir os avos na tabela.`), saida);
  }

  function dayoff() {
    const l = V.dayOff(ativos); if (!l.length) return h("p", { class: "mudo" }, "Nenhum funcionário ativo com unidade e data de nascimento.");
    const por = {}; l.forEach(x => { ((por[x.UNIDADE] ||= {})[x._m] ||= []).push(x); });
    return h("div", {}, Object.entries(por).map(([u, ms]) => h("details", {}, h("summary", {}, `UNIDADE: ${u} (${Object.values(ms).flat().length})`),
      Object.keys(ms).sort((a, b) => a - b).map(m => h("div", {}, h("b", {}, ms[m][0]["MÊS"]), tab(["Nome", "Admissão", "Aniversário"], ms[m].map(x => tr(x.NOME, br(x["ADMISSÃO"]), br(x["ANIVERSÁRIO"])))))))),
      botao("⬇ Baixar Excel do day off", async () => baixar(await tabelaExcel(l.map(x => ({ UNIDADE: x.UNIDADE, "MÊS": x["MÊS"], NOME: x.NOME, "ADMISSÃO": br(x["ADMISSÃO"]), "ANIVERSÁRIO": br(x["ANIVERSÁRIO"]) })), "DAYOFF"), "Day_Off.xlsx")));
  }

  async function fonseca() {
    const [empDados, cargoDados, cad] = await Promise.all([fb.lista("empresa_dados").catch(() => []), fb.lista("cargo_dados").catch(() => []), dados.cadastros()]);
    const eD = Object.fromEntries(empDados.map(x => [x.nome, x])), cD = Object.fromEntries(cargoDados.map(x => [x.cargo, x]));
    const todas = cad.empresas.map(e => e.nome); let ordem = [...V.ORDEM_FONSECA.filter(e => todas.includes(e)), ...todas.filter(e => !V.ORDEM_FONSECA.includes(e))]; const marcada = new Set(ordem);
    const modelo = h("select", {}, h("option", { value: "novo" }, "Relatório de Funcionários (modelo da clínica, com CSV)"), ctx.verSalario && h("option", { value: "ant" }, "Listagem anterior (com salário)"));
    const desl = h("input", { type: "checkbox", checked: true }), area = h("div"), lista = h("div");
    const afHoje = id => afast.some(a => String(a.func_id) === String(id) && a.inicio <= hojeISO() && (a.retorno ? addDias(a.retorno, -1) : "9999-12-31") >= hojeISO());
    const desenha = () => {
      pinta(lista, ordem.map((e, i) => h("div", { class: "barra" }, h("label", {}, h("input", { type: "checkbox", checked: marcada.has(e), onchange: ev => { ev.target.checked ? marcada.add(e) : marcada.delete(e); mostra(); } }), " " + e),
        h("button", { class: "btn", disabled: i === 0, onclick: () => { [ordem[i - 1], ordem[i]] = [ordem[i], ordem[i - 1]]; desenha(); } }, "▲"), h("button", { class: "btn", disabled: i === ordem.length - 1, onclick: () => { [ordem[i + 1], ordem[i]] = [ordem[i], ordem[i + 1]]; desenha(); } }, "▼"))));
      mostra();
    };
    const mostra = () => {
      const sel = ordem.filter(e => marcada.has(e));
      if (modelo.value === "novo") {
        const l = V.fonsecaNovo(fs, sel, desl.checked, eD, cD, afHoje); if (!l.length) return pinta(area, h("p", { class: "mudo" }, "Nenhum funcionário nas empresas escolhidas."));
        const fmt = x => ({ ...x, Dta_Cad: br(x.Dta_Cad), Dta_Admissao: br(x.Dta_Admissao), Dta_Demissao: br(x.Dta_Demissao) });
        const L = l.map(fmt), semSetor = [...new Set(l.filter(x => !x.Dsc_Setor).map(x => x.Dsc_Funcao))].sort(), semCnpj = sel.filter(e => !eD[e]?.cnpj);
        const csv = () => baixaBlob(cp1252(V.CAB_FONSECA.join(";") + "\r\n" + L.map(x => V.CAB_FONSECA.map(c => String(x[c] ?? "").replace(/;/g, ",")).join(";") + "\r\n").join("")), "Relatorio_de_Funcionarios.csv", "text/csv");
        pinta(area, semCnpj.length > 0 && h("div", { class: "caixa aviso-amarelo" }, "Sem CNPJ cadastrado: " + semCnpj.join(", ") + ". Preencha em “Dados da listagem” abaixo."),
          semSetor.length > 0 && h("div", { class: "caixa aviso-amarelo" }, "Sem setor cadastrado para: " + semSetor.join(", ") + ". Preencha em “Dados da listagem” abaixo."),
          tab(V.CAB_FONSECA, L.map(x => tr(...V.CAB_FONSECA.map(c => x[c])))),
          h("div", { class: "barra" }, botao("⬇ Baixar CSV (modelo da clínica)", csv), botao("⬇ Baixar Excel", async () => baixar(await tabelaExcel(L, "Funcionarios", V.CAB_FONSECA), "Relatorio_de_Funcionarios.xlsx"))));
      } else {
        const l = V.fonseca(fs, sel).map(x => ({ ...x, "ADMISSÃO": br(x["ADMISSÃO"]), "DATA DE NASCIMENTO": br(x["DATA DE NASCIMENTO"]) }));
        pinta(area, l.length ? [tab(Object.keys(l[0]), l.map(x => tr(...Object.values(x).map((v, i) => (Object.keys(x)[i] === "SALARIO" && typeof v === "number" ? moeda(v) : v))))), botao("⬇ Baixar Excel Fonseca", async () => baixar(await tabelaExcel(l, "FS"), "Listagem_Fonseca.xlsx"))] : h("p", { class: "mudo" }, "Nenhum funcionário."));
      }
    };
    [modelo, desl].forEach(x => x.addEventListener("input", mostra));
    // dados da listagem
    const eSel = h("select", {}, opcoes(todas, "", "Escolha…")), cSel = h("select", {}, opcoes(cad.cargos.map(c => c.nome), "", "Escolha…"));
    const razao = h("input"), cnpj = h("input", { placeholder: "00.000.000/0000-00" }), funcao = h("input"), cbo = h("input"), setor = h("input", { placeholder: "Ex.: Cozinha Industrial, Administrativo" });
    eSel.addEventListener("change", () => { const d = eD[eSel.value]; razao.value = d?.razao_social || ""; cnpj.value = d?.cnpj || ""; });
    cSel.addEventListener("change", () => { const d = cD[cSel.value]; funcao.value = d?.funcao || cSel.value; cbo.value = d?.cbo || ""; setor.value = d?.setor || ""; });
    const dadosForm = h("details", { class: "caixa" }, h("summary", {}, "Dados da listagem (razão social, CNPJ, CBO, setor, função)"), h("p", { class: "mudo" }, "A clínica pede razão social, CNPJ, CBO, setor e função. Preencha uma vez; vale para todas as listagens."),
      h("div", { class: "grade" }, campo("Empresa", eSel), campo("Razão social", razao), campo("CNPJ", cnpj)),
      botao("Salvar empresa", async () => { if (!eSel.value) return aviso("Escolha a empresa.", "erro"); try { await fb.salva("empresa_dados", idDe(eSel.value), { nome: eSel.value, razao_social: razao.value.trim().toUpperCase(), cnpj: cnpj.value.trim() }); eD[eSel.value] = { nome: eSel.value, razao_social: razao.value.trim().toUpperCase(), cnpj: cnpj.value.trim() }; aviso("Dados da empresa salvos."); mostra(); } catch (e) { aviso("Não salvou: " + ctx.msgErro(e), "erro"); } }),
      h("div", { class: "grade", style: "margin-top:10px" }, campo("Cargo", cSel), campo("Função (como a clínica chama)", funcao), campo("CBO (descrição da ocupação)", cbo), campo("Setor", setor)),
      botao("Salvar cargo", async () => { if (!cSel.value) return aviso("Escolha o cargo.", "erro"); const d = { cargo: cSel.value, funcao: funcao.value.trim(), cbo: cbo.value.trim(), setor: setor.value.trim() }; try { await fb.salva("cargo_dados", idDe(cSel.value), d); cD[cSel.value] = d; aviso("Dados do cargo salvos."); mostra(); } catch (e) { aviso("Não salvou: " + ctx.msgErro(e), "erro"); } }));
    setTimeout(desenha, 0);
    return h("div", {}, campo("Modelo da listagem", modelo), h("p", { class: "mudo" }, "Empresas (use ▲▼ para mudar a ordem do relatório):"), lista, h("label", {}, desl, " Incluir desligados (a clínica pede a data de demissão)"), area, dadosForm);
  }

  async function lifecard() {
    const [regrasL, cad] = await Promise.all([fb.lista("lifecard_regras").catch(() => []), dados.cadastros()]);
    const regras = Object.fromEntries(regrasL.map(r => [r.chave, r.sindicato])), valor = V.getp(par, "lifecard.valor"), area = h("div");
    const desenha = () => {
      const l = V.lifecard(ativos, regras, valor), nomes = Object.fromEntries(fs.map(f => [String(f.id), f.nome]));
      const eSel = h("select", {}, opcoes(cad.empresas.map(e => e.nome), "", "Escolha…")), eSind = h("input"), pessoa = escolheFunc(ativos, "Funcionário (exceção)"), fSind = h("input");
      const grava = async (chave, sind) => { if (!sind.trim()) return aviso("Informe o sindicato.", "erro"); try { await fb.salva("lifecard_regras", idDe(chave), { chave, sindicato: sind.trim().toUpperCase() }); regras[chave] = sind.trim().toUpperCase(); aviso("Regra salva."); desenha(); } catch (e) { aviso("Não salvou: " + ctx.msgErro(e), "erro"); } };
      pinta(area, tab(["Nome completo", "CPF", "Unidade", "Data de nasc", "CNPJ", "Sindicato", "Valor"], l.map(x => tr(x["NOME COMPLETO"], x.CPF, x.UNIDADE, br(x["DATA DE NASC"]), x.CNPJ, x.SINDICATO, moeda(x.VALOR)))),
        botao("⬇ Baixar Excel Lifecard", async () => baixar(await lifecardExcel(l.map(x => ({ ...x, "DATA DE NASC": br(x["DATA DE NASC"]) }))), "Listagem_Lifecard.xlsx")),
        h("details", { class: "caixa" }, h("summary", {}, "Sindicato por empresa e exceções por funcionário"),
          h("div", { class: "grade" }, campo("Empresa", eSel), campo("Sindicato da empresa", eSind)), botao("Definir para a empresa", () => eSel.value ? grava("E:" + eSel.value, eSind.value) : aviso("Escolha a empresa.", "erro")),
          pessoa.el, campo("Sindicato do funcionário", fSind), botao("Definir para o funcionário", () => pessoa.valor() ? grava("F:" + pessoa.valor().id, fSind.value) : aviso("Escolha o funcionário.", "erro")),
          Object.keys(regras).length > 0 && h("div", {}, h("h4", {}, "Regras"), tab(["Regra", "Sindicato", ""], Object.keys(regras).sort().map(k => h("tr", {}, h("td", {}, k.startsWith("E:") ? `Empresa ${k.slice(2)}` : `Funcionário ${nomes[k.slice(2)] || k.slice(2)}`), h("td", {}, regras[k]),
            h("td", {}, h("button", { class: "btn perigo", onclick: async () => { await fb.remove("lifecard_regras", idDe(k)); delete regras[k]; desenha(); } }, "Remover")))))),
          h("p", { class: "mudo" }, "Empresa “SEM REGISTRO” usa a regra da 3 AB MATRIZ, como na macro. O valor por funcionário fica em Parâmetros (lifecard.valor).")));
    };
    desenha(); return area;
  }
}
