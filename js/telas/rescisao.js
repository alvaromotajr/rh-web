import { h, campo, opcoes, moeda, pinta, br } from "../util.js";
import * as dados from "../dados.js";
import * as V from "../verbas.js";
import { escolheFunc } from "../ui.js";
import { rescisaoExcel, baixar } from "../excel.js";
import { hojeISO } from "../regras.js";

export async function render(el, ctx) {
  el.append(h("h2", {}, "Simulação de rescisão"));
  if (!ctx.verSalario) { el.append(h("div", { class: "caixa erro" }, "Esta tela mostra salários. Peça ao administrador a permissão “pode ver salário”.")); return; }
  const [fs, par] = await Promise.all([dados.funcionariosComSalario(ctx), dados.parametros()]);
  const ativos = fs.filter(dados.ativo), pessoa = escolheFunc(ativos, "Funcionário", () => calc());
  const data = h("input", { type: "date", value: hojeISO() }), modelo = h("select", {}, V.MODELOS.map(m => h("option", {}, m)));
  const aviso = h("select", {}, ["Trabalhado", "Indenizado"].map(m => h("option", {}, m))), ferias = h("input", { type: "number", min: 0, step: 1, value: 0 });
  const nota = h("div", { class: "caixa" }), saida = h("div");
  const semAviso = () => modelo.value === V.MODELOS[1] || modelo.value === V.MODELOS[4];
  const calc = () => {
    nota.textContent = V.NOTAS[modelo.value]; aviso.disabled = semAviso();
    const f = pessoa.valor();
    if (!f || !data.value) return pinta(saida, h("p", { class: "mudo" }, "Selecione o funcionário e informe a data para ver a simulação."));
    if (!f.admissao || !f.salario) return pinta(saida, h("div", { class: "caixa erro" }, "O funcionário precisa ter data de admissão e salário cadastrados."));
    if (data.value < f.admissao) return pinta(saida, h("div", { class: "caixa erro" }, "A data da rescisão não pode ser anterior à admissão."));
    const ind = aviso.value === "Indenizado" && !semAviso(), qtd = +ferias.value || 0;
    const r = V.rescisao(f.admissao, data.value, f.salario, ind, qtd, modelo.value, par);
    const cab = [["Nome completo", f.nome], ["CPF", f.cpf || ""], ["Matrícula", f.matricula || ""], ["Cargo", f.cargo || ""], ["Salário bruto", f.salario], ["Modelo", modelo.value], ["Data de contratação", br(f.admissao)],
      ["Aviso prévio", aviso.value], ["Início do aviso", br(data.value)], ["Data de demissão (fim do aviso)", br(r.fim_aviso)], ["Férias vencidas (qtd)", qtd]];
    const tab = (cols, linhas) => h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, cols.map(c => h("th", {}, c)))), h("tbody", {}, linhas)));
    const m = (t, v) => h("div", { class: "caixa", style: "flex:1;min-width:180px" }, h("div", { class: "mudo" }, t), h("b", { style: "font-size:1.2em" }, moeda(v)));
    let comp = null;
    if ([V.MODELOS[0], V.MODELOS[2], V.MODELOS[3]].includes(modelo.value)) {
      const rt = V.rescisao(f.admissao, data.value, f.salario, false, qtd, modelo.value, par), ri = V.rescisao(f.admissao, data.value, f.salario, true, qtd, modelo.value, par);
      const val = x => { const o = {}; x.linhas.forEach(l => { const k = l[0].split(" (")[0]; o[k] = (o[k] || 0) + (l[3] || 0) - (l[4] || 0); }); return o; };
      const vt = val(rt), vi = val(ri), ks = [...new Set([...Object.keys(vt), ...Object.keys(vi)])].filter(k => (vt[k] || 0) || (vi[k] || 0));
      comp = h("details", {}, h("summary", {}, "Comparar aviso prévio trabalhado x indenizado"), tab(["Verba", "Trabalhado", "Indenizado", "Diferença"], [
        ...ks.map(k => h("tr", {}, h("td", {}, k), h("td", { class: "dir" }, moeda(vt[k] || 0)), h("td", { class: "dir" }, moeda(vi[k] || 0)), h("td", { class: "dir" }, moeda((vi[k] || 0) - (vt[k] || 0))))),
        h("tr", {}, h("td", {}, h("b", {}, "LÍQUIDO")), h("td", { class: "dir" }, moeda(rt.liquido)), h("td", { class: "dir" }, moeda(ri.liquido)), h("td", { class: "dir" }, moeda(ri.liquido - rt.liquido)))]),
        h("p", { class: "mudo" }, "Indenizado: a empresa paga o aviso inteiro (30 dias + 3 por ano trabalhado) e projeta 13º e férias desse período. Trabalhado: a pessoa cumpre os 30 dias (pagos na folha normal) e a rescisão paga só os dias extras do aviso proporcional."));
    }
    pinta(saida, tab(["Campo", "Valor"], cab.map(([k, v]) => h("tr", {}, h("td", {}, k), h("td", {}, typeof v === "number" && k === "Salário bruto" ? moeda(v) : String(v))))),
      h("h3", {}, "Verbas"), tab(["Verbas / Destaques", "Referência", "Base", "Proventos", "Descontos"], r.linhas.map(l => h("tr", {}, h("td", {}, l[0]), h("td", {}, l[1]), h("td", { class: "dir" }, moeda(l[2])), h("td", { class: "dir" }, l[3] == null ? "" : moeda(l[3])), h("td", { class: "dir" }, l[4] == null ? "" : moeda(l[4]))))),
      h("div", { class: "barra", style: "flex-wrap:wrap" }, m("Total de proventos", r.proventos), m("Total de descontos", r.descontos), m("Valor líquido", r.liquido)),
      h("div", { class: "barra", style: "flex-wrap:wrap" }, m("Saldo FGTS estimado", r.fgts), m(`Multa rescisória (${Math.round(r.multa_pct * 100)}%)`, r.multa), m(`FGTS para saque (${Math.round(r.saque_pct * 100)}%)`, r.saque)),
      h("p", { class: "mudo" }, "Simulação com as regras gerais da CLT por tipo de demissão e as tabelas de INSS e IRRF de Parâmetros. Confirme com a contabilidade antes de pagar."), comp,
      h("div", { class: "barra", style: "margin-top:12px" }, h("button", { class: "btn", onclick: async () => baixar(await rescisaoExcel(r, cab), `Simulacao_Rescisao_${f.nome.replace(/ /g, "_")}.xlsx`) }, "⬇ Baixar simulação em Excel")));
  };
  [data, modelo, aviso, ferias].forEach(x => x.addEventListener("input", calc));
  el.append(h("div", { class: "caixa" }, pessoa.el, h("div", { class: "grade" }, campo("Data da rescisão / comunicação", data), campo("Modelo de demissão", modelo), campo("Aviso prévio", aviso, "Em pedido de demissão, Indenizado = não cumpriu o aviso (30 dias descontados)."), campo("Férias vencidas (períodos)", ferias))), nota, saida);
  calc();
}
