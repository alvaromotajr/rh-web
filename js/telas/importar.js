import { h, aviso, confirma } from "../util.js";
import * as fb from "../fb.js";

// Colunas que ficam na coleção "sigiloso" (só quem pode ver salário lê).
const COLECOES = ["cargos", "empresas", "unidades", "turnos", "funcionarios", "sigiloso", "faltas", "horas_extras", "ferias", "atestados", "vt", "vr", "afastamentos", "cids", "feriados_extras", "parametros",
  "salarios", "adiantamentos", "adiant_gerado", "adiant_excecoes", "antecipacoes", "antec_parcelas", "avulsos", "reembolsos", "convenio", "coparticipacao", "plr_folha", "criterios_avaliacao", "avaliacoes", "decimo_fechado", "organograma", "unidade_emails", "mensagens_log", "mensagens_config", "banco_horas", "experiencia", "historico_salarial", "lifecard_regras", "empresa_dados", "cargo_dados"];
const ROTULO = { banco_horas: "Banco de horas", experiencia: "Contratos de experiência", historico_salarial: "Histórico de cargo/salário", lifecard_regras: "Regras do Lifecard", empresa_dados: "Dados das empresas", cargo_dados: "Dados dos cargos", cargos: "Cargos", empresas: "Empresas", unidades: "Unidades", turnos: "Turnos", funcionarios: "Funcionários", sigiloso: "Salários", faltas: "Faltas", horas_extras: "Horas extras", ferias: "Férias",
  atestados: "Atestados", vt: "VT", vr: "VR", afastamentos: "Afastamentos", cids: "CIDs", feriados_extras: "Feriados extras", parametros: "Parâmetros",
  salarios: "Pagamento de salário", adiantamentos: "Adiantamentos", adiant_gerado: "Adiantamento (datas)", adiant_excecoes: "Percentuais diferentes", antecipacoes: "Antecipações", antec_parcelas: "Parcelas de antecipação",
  avulsos: "Avulsos", reembolsos: "Reembolsos", convenio: "Convênio médico", coparticipacao: "Coparticipação", plr_folha: "PLR da folha", criterios_avaliacao: "Critérios da avaliação", avaliacoes: "Avaliações mensais", decimo_fechado: "13º (valores da contabilidade)", organograma: "Organograma", unidade_emails: "E-mails das unidades", mensagens_log: "Mensagens já enviadas", mensagens_config: "Textos das mensagens" };

export async function render(el, ctx) {
  el.append(h("h2", {}, "Importar dados"));
  const arq = h("input", { type: "file", accept: ".json,application/json" });
  const resumo = h("div"), saida = h("div");
  let json = null;
  el.append(h("div", { class: "caixa aviso-amarelo" }, "Use para trazer os dados do sistema antigo (arquivo ", h("b", {}, "rh_dados.json"), " gerado pelo exportador). Se o funcionário já existir aqui, os dados dele serão sobrescritos pelos do arquivo."),
    h("div", { class: "caixa" }, h("div", { class: "campo" }, h("span", {}, "Arquivo rh_dados.json"), arq), resumo), saida);

  arq.addEventListener("change", async () => {
    json = null; resumo.replaceChildren(); saida.replaceChildren();
    const f = arq.files[0]; if (!f) return;
    try { json = JSON.parse(await f.text()); } catch { aviso("Este arquivo não é um JSON válido.", "erro"); return; }
    if (!COLECOES.some(c => (json[c] || []).length)) { aviso("Arquivo não parece ser do exportador do RH.", "erro"); json = null; return; }
    resumo.append(h("p", {}, "O arquivo contém:"), h("ul", {}, COLECOES.filter(c => (json[c] || []).length).map(c => h("li", {}, `${ROTULO[c]}: ${(json[c] || []).length}`))),
      h("button", { class: "btn primario", onclick: importar }, "Importar agora"));
  });

  async function importar() {
    if (!(await confirma("Importar estes dados para o sistema online?", "Importar"))) return;
    const ops = [];
    for (const c of COLECOES) for (const r of json[c] || []) { const { id, ...dados } = r; ops.push({ col: c, id, dados }); }
    if ((json.funcionarios || []).length) ops.push({ col: "config", id: "contadores", dados: { func: Math.max(0, ...json.funcionarios.map(f => Number(f.id) || 0)) } });
    const barra = h("progress", { max: ops.length, value: 0, style: "width:100%" });
    saida.replaceChildren(h("div", { class: "caixa" }, h("p", {}, "Importando… não feche esta página."), barra));
    try {
      await fb.lote(ops, (n) => { barra.value = n; });
      saida.replaceChildren(h("div", { class: "caixa" }, h("b", {}, "Pronto! "), `${ops.length} registros importados. Abra “Funcionários” para conferir.`));
    } catch (e) { saida.replaceChildren(h("div", { class: "caixa erro" }, "Falhou: " + ctx.msgErro(e) + ". Nada foi apagado; você pode tentar de novo.")); }
  }
}
