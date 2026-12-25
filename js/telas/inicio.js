import { h, br } from "../util.js";
import * as dados from "../dados.js";
import * as fb from "../fb.js";

export async function render(el, ctx) {
  el.append(h("h2", {}, "Início"));
  if (ctx.admin) {   // lembrete de backup (a cada 7 dias)
    try {
      const u = await fb.pega("parametros", "backup.ultimo"), d = u ? String(JSON.parse(u.valor)).slice(0, 10) : null, dias = d ? Math.floor((Date.now() - Date.parse(d)) / 864e5) : null;
      if (dias == null || dias >= 7) el.append(h("a", { class: "caixa aviso-amarelo", href: "#/backup", style: "display:block;text-decoration:none;color:inherit" }, dias == null ? "💾 Você ainda não baixou nenhum backup. Clique aqui para baixar." : `💾 O último backup foi há ${dias} dias. Clique aqui para baixar um novo.`));
    } catch { /* sem permissão: ignora */ }
  }
  if (!ctx.pode("lista")) { el.append(h("div", { class: "caixa" }, "Bem-vindo(a), " + ctx.eu.nome + ".")); return; }
  const fs = (await dados.funcionarios(ctx)).filter(dados.ativo);
  const conta = campo => { const m = {}; fs.forEach(f => { const k = f[campo] || "(sem)"; m[k] = (m[k] || 0) + 1; }); return Object.entries(m).sort((a, b) => a[0].localeCompare(b[0], "pt-BR")); };
  const card = (t, n, link) => h("a", { class: "card", href: link || "#/funcionarios", style: "text-decoration:none;color:inherit" }, h("div", { class: "t" }, t), h("div", { class: "n" }, n));
  el.append(h("div", { class: "cards" }, card("Funcionários ativos", fs.length), conta("empresa").map(([k, n]) => card(k, n))));
  el.append(h("h3", {}, "Por unidade"), h("div", { class: "cards" }, conta("unidade").map(([k, n]) => card(k, n))));

  const mes = String(new Date().getMonth() + 1).padStart(2, "0");
  const aniv = fs.filter(f => (f.data_nasc || "").slice(5, 7) === mes).sort((a, b) => a.data_nasc.slice(8).localeCompare(b.data_nasc.slice(8)));
  el.append(h("h3", {}, "Aniversariantes do mês"));
  el.append(aniv.length ? h("div", { class: "tabela-rolagem" }, h("table", {}, h("tbody", {}, aniv.map(f =>
    h("tr", {}, h("td", {}, f.data_nasc.slice(8) + "/" + mes), h("td", {}, f.nome), h("td", {}, f.unidade || ""), h("td", {}, f.empresa || "")))))) : h("p", { class: "mudo" }, "Nenhum aniversariante neste mês."));
}
