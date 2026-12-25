import { pinta, h, campo, aviso, moeda, opcoes, idDe } from "../util.js";
import * as fb from "../fb.js";
import * as dados from "../dados.js";
import * as R from "../regras.js";
import * as M from "../mensagens.js";

const agora = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };

async function copia(html, texto) {
  try { await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([texto], { type: "text/plain" }) })]); return true; }
  catch { try { await navigator.clipboard.writeText(texto); return "texto"; } catch { return false; } }
}

export async function render(el, ctx) {
  el.append(h("h2", {}, "Mensagens"));
  const [fs, ferias, cfgL, log, dest] = await Promise.all([dados.funcionarios(ctx), dados.consulta("ferias", ctx).catch(() => []), fb.lista("mensagens_config").catch(() => []), fb.lista("mensagens_log").catch(() => []), fb.lista("unidade_emails").catch(() => [])]);
  const cfg = Object.fromEntries(cfgL.map(c => [c.chave || c.id, c.valor])), D = { fs, ferias, cfg, log };
  const abas = h("div", { class: "abas" }), corpo = h("div"); let aba = "dia";
  const recarrega = () => { el.replaceChildren(); return render(el, ctx); };
  const desenha = () => { pinta(abas, [["dia", "💬 Mensagens do dia"], ["fer", "🏖 Confirmação de férias (e-mail)"]].map(([k, t]) => h("button", { class: aba === k ? "ativa" : "", onclick: () => { aba = k; desenha(); } }, t))); pinta(corpo, aba === "dia" ? doDia() : confirmacao()); };

  const marca = async (m, canal, desfazer) => { const id = M.idLog(m.tipo, m.func_id, m.chave, canal); if (desfazer) await fb.remove("mensagens_log", id); else await fb.salva("mensagens_log", id, { tipo: m.tipo, func_id: m.func_id, chave: m.chave, canal, data: agora() }, false); recarrega(); };

  function doDia() {
    const hoje = R.hojeISO(), lista = M.doDia(D, hoje), vars = {};
    const campos = Object.keys(M.TIPOS).flatMap(t => { vars["txt_" + t] = h("textarea", { rows: 3 }, M.cfg(cfg, "txt_" + t)); vars["assunto_" + t] = h("input", { value: M.cfg(cfg, "assunto_" + t) }); return [campo(`Texto — ${M.TIPOS[t]}`, vars["txt_" + t]), campo(`Assunto do e-mail — ${M.TIPOS[t]}`, vars["assunto_" + t])]; });
    vars.dias_ferias = h("input", { type: "number", min: 0, max: 60, value: M.cfg(cfg, "dias_ferias") }); vars.dias_retorno = h("input", { type: "number", min: 0, max: 30, value: M.cfg(cfg, "dias_retorno") });
    return h("div", {}, h("h3", {}, "Para enviar hoje"),
      !lista.length && h("p", { class: "mudo" }, "Nada para hoje: sem aniversário, sem férias começando e sem retorno próximo."),
      lista.map(m => { const link = M.linkWhatsapp(m.telefone, m.texto), wa = "whatsapp" in m.feito, em = "email" in m.feito;
        return h("div", { class: "caixa" }, h("b", {}, `${M.TIPOS[m.tipo]} — ${m.nome}`), h("div", { class: "mudo" }, `${m.empresa || ""} • ${m.unidade || ""}`), h("p", {}, m.texto),
          h("div", { class: "barra" },
            link ? h("a", { class: "btn", href: link, target: "_blank", rel: "noopener" }, "💬 Abrir WhatsApp") : h("span", { class: "mudo" }, "⚠ Sem telefone válido no cadastro"),
            h("button", { class: "btn", onclick: () => marca(m, "whatsapp", wa) }, wa ? "↩ Desfazer WhatsApp" : "✔ Marcar WhatsApp como enviado"),
            m.email ? h("a", { class: "btn", href: M.linkEmail(m.email, m.assunto, m.texto), target: "_blank", rel: "noopener" }, "📧 Abrir no e-mail") : h("span", { class: "mudo" }, "⚠ Sem e-mail no cadastro"),
            m.email && h("button", { class: "btn", onclick: () => marca(m, "email", em) }, em ? "↩ Desfazer e-mail" : "✔ Marcar e-mail como enviado")),
          (wa || em) && h("div", { class: "mudo" }, [wa && `WhatsApp enviado em ${m.feito.whatsapp}. `, em && `E-mail enviado em ${m.feito.email}.`]));
      }),
      h("details", { class: "caixa" }, h("summary", {}, "✏️ Textos das mensagens"), h("p", { class: "mudo" }, "Pode usar: {nome} {nome_completo} {empresa} {saida} {retorno} {dias} {volta}"),
        h("div", { class: "grade" }, campos, campo("Avisar das férias quantos dias antes?", vars.dias_ferias), campo("Avisar do retorno quantos dias antes?", vars.dias_retorno)),
        h("div", { class: "barra", style: "margin-top:10px" }, h("button", { class: "btn primario", onclick: async () => {
          if (!ctx.admin && !ctx.pode("msg")) return; try { await fb.lote(Object.entries(vars).map(([k, i]) => ({ col: "mensagens_config", id: k, dados: { chave: k, valor: String(i.value) } }))); aviso("Salvo."); recarrega(); } catch (e) { aviso("Não salvou: " + ctx.msgErro(e), "erro"); } } }, "💾 Salvar textos"))),
      h("p", { class: "mudo" }, "O site não envia e-mail sozinho (não tem servidor para isso): ele deixa a mensagem pronta e abre no seu programa de e-mail ou no WhatsApp. O envio automático do sistema antigo continua funcionando lá, se você quiser manter."));
  }

  function confirmacao() {
    const hoje = new Date(), prox = [hoje.getFullYear() + Math.floor(hoje.getMonth() + 1) / 12 | 0, (hoje.getMonth() + 1) % 12 + 1];
    const ops = Array.from({ length: 5 }, (_, i) => { const t = prox[0] * 12 + prox[1] - 1 + i - 1; return [Math.floor(t / 12), t % 12 + 1]; });
    const sel = h("select", {}, ops.map(([a, m], i) => h("option", { value: i, selected: i === 1 }, `${M.MESES[m - 1][0] + M.MESES[m - 1].slice(1).toLowerCase()}/${a}`))), area = h("div");
    const dm = Object.fromEntries(dest.map(d => [d.unidade, d])), ass = h("textarea", { rows: 2 }, M.cfg(cfg, "ferias_assinatura"));
    const mostra = () => {
      const [ano, mes] = ops[+sel.value], dados_ = M.feriasDoMes(D, ano, mes), us = Object.keys(dados_);
      if (!us.length) return pinta(area, h("p", { class: "mudo" }, "Nenhuma férias lançada para este mês."));
      const tabD = Object.fromEntries([...new Set([...us, ...dest.map(d => d.unidade)])].map(u => [u, { r: h("input", { value: dm[u]?.responsavel || "" }), e: h("input", { value: dm[u]?.email || "" }), c: h("input", { value: dm[u]?.copia || "" }) }]));
      pinta(area, h("details", { class: "caixa", open: !us.every(u => dm[u]?.email) }, h("summary", {}, "📮 Responsável e e-mail de cada unidade"),
        h("div", { class: "tabela-rolagem" }, h("table", {}, h("thead", {}, h("tr", {}, ["Unidade", "Responsável", "E-mail", "Cópia (separar com ;)"].map(c => h("th", {}, c)))), h("tbody", {}, Object.entries(tabD).map(([u, x]) => h("tr", {}, h("td", {}, u), h("td", {}, x.r), h("td", {}, x.e), h("td", {}, x.c)))))),
        campo("Assinatura do e-mail", ass),
        h("div", { class: "barra", style: "margin-top:10px" }, h("button", { class: "btn primario", onclick: async () => {
          try { await fb.lote([...Object.entries(tabD).map(([u, x]) => ({ col: "unidade_emails", id: idDe(u), dados: { unidade: u, responsavel: x.r.value.trim(), email: x.e.value.trim(), copia: x.c.value.trim() } })), { col: "mensagens_config", id: "ferias_assinatura", dados: { chave: "ferias_assinatura", valor: ass.value } }]); aviso("Salvo."); recarrega(); } catch (e) { aviso("Não salvou: " + ctx.msgErro(e), "erro"); } } }, "💾 Salvar destinatários e assinatura"))),
        us.map(u => { const d = dm[u] || {}, em = M.emailFerias(dados_[u], ano, mes, d, M.cfg(cfg, "ferias_assinatura")), chave = `${u}|${ano}-${String(mes).padStart(2, "0")}`, idl = M.idLog("confirma", 0, chave, "email"), ja = log.find(l => l.id === idl), prev = h("div");
          prev.innerHTML = em.html;
          return h("div", { class: "caixa" }, h("b", {}, `${u} — ${dados_[u].length} pessoa(s)`), h("div", { class: "mudo" }, `para: ${d.email || "⚠ sem e-mail cadastrado"}${d.copia ? " • cópia: " + d.copia : ""}`), h("div", { class: "mudo" }, "Assunto: " + em.assunto), prev,
            ja && h("div", { class: "etq" }, `Marcado como enviado em ${ja.data}`),
            h("div", { class: "barra", style: "margin-top:10px" },
              h("button", { class: "btn primario", onclick: async () => { const r = await copia(em.html, em.texto); aviso(r === true ? "E-mail copiado: cole no corpo do e-mail (Ctrl+V)." : r === "texto" ? "Copiado só o texto (o navegador não deixou copiar a tabela)." : "Não consegui copiar.", r ? "ok" : "erro"); } }, "📋 Copiar e-mail (com a tabela)"),
              d.email && h("a", { class: "btn", href: M.linkEmail(d.email, em.assunto, em.texto, (d.copia || "").replace(/;/g, ",")), target: "_blank", rel: "noopener" }, "📧 Abrir no e-mail (texto simples)"),
              h("button", { class: "btn", onclick: async () => { if (ja) await fb.remove("mensagens_log", idl); else await fb.salva("mensagens_log", idl, { tipo: "confirma", func_id: "0", chave, canal: "email", data: agora() }, false); recarrega(); } }, ja ? "↩ Desfazer “enviado”" : "✔ Marcar como enviado")));
        }));
    };
    sel.addEventListener("change", mostra); setTimeout(mostra);
    return h("div", {}, h("p", { class: "mudo" }, "Monta o e-mail pedindo a confirmação das férias do mês, um por unidade, com a tabela pronta. Clique em “Copiar e-mail” e cole no corpo de um e-mail novo (a tabela vai junto). Entram as férias lançadas na tela Férias que caem no mês escolhido."), h("div", { class: "barra" }, campo("Mês das férias", sel)), area);
  }
  el.append(abas, corpo); desenha();
}
