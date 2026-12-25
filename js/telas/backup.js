import { h, aviso, confirma } from "../util.js";
import * as fb from "../fb.js";

// Tudo o que o sistema guarda (menos logins). O arquivo tem CPF e salários: guarde em lugar seguro e nunca no GitHub.
export const COLECOES_BACKUP = ["cargos", "empresas", "unidades", "turnos", "funcionarios", "sigiloso", "faltas", "horas_extras", "ferias", "atestados", "vt", "vr", "afastamentos", "cids", "feriados_extras", "parametros",
  "salarios", "adiantamentos", "adiant_gerado", "adiant_excecoes", "antecipacoes", "antec_parcelas", "avulsos", "reembolsos", "convenio", "coparticipacao", "plr_folha", "criterios_avaliacao", "avaliacoes", "decimo_fechado",
  "organograma", "unidade_emails", "mensagens_log", "mensagens_config", "banco_horas", "experiencia", "historico_salarial", "lifecard_regras", "empresa_dados", "cargo_dados"];

export async function render(el, ctx) {
  el.append(h("h2", {}, "Backup"));
  const ultimo = await fb.pega("parametros", "backup.ultimo").catch(() => null), st = h("p", { class: "mudo" });
  const quando = ultimo ? (() => { try { return JSON.parse(ultimo.valor); } catch { return ultimo.valor; } })() : null;
  el.append(h("div", { class: "caixa" }, h("p", {}, quando ? `Último backup baixado: ${String(quando).slice(0, 10).split("-").reverse().join("/")}.` : "Nenhum backup baixado ainda."),
    h("p", { class: "mudo" }, "Baixa um arquivo com todos os dados do sistema (menos os logins). Faça pelo menos uma vez por semana e guarde em um lugar seguro (pen drive, Google Drive pessoal…). ", h("b", {}, "O arquivo tem CPF e salários: nunca coloque no GitHub.")),
    h("div", { class: "barra" }, h("button", { class: "btn primario", onclick: async ev => {
      const bt = ev.currentTarget; bt.disabled = true; st.textContent = "Lendo os dados… (pode levar um minuto)";
      try {
        const out = { versao: 1, gerado_em: new Date().toISOString() }, ok = [];
        for (const c of COLECOES_BACKUP) { try { out[c] = (await fb.lista(c)).map(x => x); ok.push(c); } catch { out[c] = []; } st.textContent = `Lendo ${c}…`; }
        const hoje = new Date().toISOString().slice(0, 10);
        const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: "application/json" })); a.download = `rh_backup_${hoje}.json`; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
        await fb.salva("parametros", "backup.ultimo", { chave: "backup.ultimo", valor: JSON.stringify(hoje) });
        st.textContent = `Pronto: ${ok.length} coleções, ${ok.reduce((s, c) => s + out[c].length, 0)} registros. Arquivo rh_backup_${hoje}.json baixado.`;
      } catch (e) { st.textContent = ""; aviso("Falhou: " + ctx.msgErro(e), "erro"); }
      bt.disabled = false; } }, "⬇ Baixar backup agora")), st),
    h("div", { class: "caixa" }, h("h3", {}, "Para restaurar"), h("p", {}, "Em “Importar dados”, escolha o arquivo de backup. Ele recoloca tudo como estava na data do backup (registros que você criou depois ficam; os que existem no arquivo são sobrescritos).")));
}
