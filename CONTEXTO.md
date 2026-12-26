# CONTEXTO — RH online (para outras IAs)
Versão web do Sistema Departamento Pessoal (o original é Streamlit+SQLite, pasta rh_web). Usuária: profissional de DP/HR brasileira, iniciante em programação, dislexia: respostas curtas, em português, blocos pequenos.
- Hospedagem: GitHub Pages (estático) + Firebase Auth (e-mail/senha) + Firestore. Igual ao Sistema Financeiro dela. Sem build: HTML + JS (ES modules) + CDN gstatic do Firebase 10.12.2.
- `js/fb.js` é a ÚNICA camada que fala com o Firebase. Telas em `js/telas/*.js` exportam `render(el, ctx)`; `app.js` faz login, menu, rota por hash.
- Coleções: `funcionarios` (sem salário), `sigiloso` (salario, bonif_fixa; só quem tem ver_salario), `cargos`, `empresas`, `unidades`, `turnos`, `usuarios/{uid}` (papel, permissoes[], unidades[], ver_salario, ativo), `config/contadores` (func).
- Ids de funcionário = id numérico do SQLite antigo (string). Segurança em `firestore.rules` (admin mestre por e-mail; unidades limitam leitura).
- Dados do sistema antigo entram por "Importar dados" (rh_dados.json gerado por exportar_rh.py). NUNCA subir rh.db/rh_dados.json no GitHub (CPF, salários).
- Etapa 1 pronta: login, Funcionários, Cadastros, Usuários, Importar. Etapa 2 pronta: Faltas, Horas extras (inclui lançar período e importar planilha de fechamento via SheetJS), Férias, Atestados, VT, VR. Próximas: 3 folha, adiantamento, pagamento, recibos; 4 13º, antecipações, PLR, avaliações, organograma, mensagens, afastamentos (tela).
- Lançamentos (faltas, horas_extras, ferias, atestados, vt, vr, afastamentos) guardam `func_id` (string) e `unidade` copiada do funcionário (as regras filtram por unidade). faltas/horas_extras têm `comp` (AAAA-MM; dia 21 a 20). vt/vr: id `AAAA-MM_func`. Permissões: lista, editar, cadastros, faltas, he, ferias, atestados, vt, vr.
- `js/regras.js` tem as regras puras (janela, feriados, dias úteis, VT mês seguinte, conferências). Já conferido contra o Python (dias úteis, período aquisitivo, fechamento.xlsx).
- Regras de negócio a portar (ver rh_web/CONTEXTO.md): competência AAAA-MM; janela de HE dia 21 a 20; VT paga o mês seguinte; férias confirmadas; SEM REGISTRO é empresa.
- Testado só com Firebase simulado (Playwright); regras do Firestore não foram testadas no Firebase real.
- Etapa 3 pronta: Folha (`telas/folha.js`), Adiantamento, Pagamento de salário (lista, ajuda de custo por fora, avulsos, recibos) e Antecipações. Contas em `js/pagamento.js` (puro, sem Firebase): conferido contra o Python do rh_web (folha 4 meses × todas as empresas, recibos, extras, adiantamento, lista de salário: 3.306 comparações, 0 diferenças; PLR fora).
- `js/basepag.js` carrega tudo e monta `D`; `js/excel.js` gera Excel com ExcelJS (cdnjs): folha, adiantamento, pagamento, recibos. PDF da folha = impressão do navegador.
- Coleções novas: salarios e adiantamentos (id AAAA-MM_func), adiant_gerado (id comp), adiant_excecoes (id func), antecipacoes, antec_parcelas, avulsos, reembolsos, convenio, coparticipacao, plr_folha (PLR manual por enquanto; cálculo vem com avaliações na etapa 4). Permissões novas: folha, adiant, pagto, antec — todas exigem também "ver salário" (regra `finan()`/`fin(p)`).
- Regras: folha de UMA empresa por vez; DESC ALIM zerado só no mês com mais dias de férias confirmadas; VT sem férias confirmadas >50% do mês seguinte (folha E recibo); antecipação descontada só em adiantamento/pagamento, nunca na folha; sincronizar_* só pela diferença.
- Ainda não portado: importar recibos do contador (PDF), 13º, PLR automático, avaliações, rescisão, tela de convênio/coparticipação (dados vêm do import).
- Etapa 4A pronta: Avaliação mensal (`telas/avaliacao.js`; doc `avaliacoes/AAAA-MM_func` {func_id, ano, mes, ym, semestre 'AAAA-S', unidade, notas{sigla:nota}, obs}), PLR do semestre + critérios (`telas/plr.js`, coleção `criterios_avaliacao`), 13º (`telas/decimo.js`, `decimo_fechado` id ano_parcela_func), Afastamentos (`telas/afastamentos.js`, perm `afast`), Parâmetros (admin; coleção `parametros` {chave, valor JSON}). Contas em `js/plr.js` (conferido com o Python: 3.640 comparações, 0 diferenças; arredondamento igual ao round() do Python via toFixed). PLR entra na folha automático nos meses plr.mes_pagto_s1/s2 (basepag.js); `plr_folha` manual tem prioridade.
- Permissões novas: avaliacao (limitada pelas unidades do usuário), plr, dec (exigem ver salário), afast. Não portado ainda: rescisão, leitura de PDF dos recibos, banco de horas, contrato de experiência, relatórios, calculadora de HE.

## Etapa 4B
- Telas: organograma (perm org), mensagens (perm msg), backup (admin). Início mostra lembrete de backup (>7 dias) para admin.
- Coleções: organograma, unidade_emails, mensagens_log, mensagens_config (nunca exportar smtp_senha).
- Sem envio automático de e-mail (site estático): wa.me, mailto, copiar HTML.
- Backup = JSON de todas as coleções; restaura por Importar dados.
- Não portado: rescisão, banco de horas, contrato experiência, relatórios, calculadora HE, importar recibos PDF.

## Etapa 5
- Telas: rescisao (perm resc), cargo (perm cargo; salário via `sigiloso`), banco (banco), experiencia (exp), relatorios (rel: cesta, day off, Fonseca, Lifecard), calculadora (calc).
- Coleções: banco_horas, experiencia, historico_salarial (campo seq = ordem), lifecard_regras, empresa_dados, cargo_dados.
- Regras puras em js/verbas.js (conferidas com o Python: 23.518 comparações, 0 diferenças).
- Excel da rescisão: valores prontos (o antigo tinha fórmulas).
- Ainda não portado: importar recibos do contador (PDF), Manual do Usuário, seções extras do fechamento.

## Etapa 6
- js/pdfrec.js: leitura dos PDFs (pdf.js 3.11.174 via cdnjs) – ler13, lerMensal, casar. Conferido com o Python (497 comparações).
- 13º: painel “Ler PDFs” nas parcelas; Pagamento de salário: painel “Importar recibos do contador (PDF)”.
- telas/ajuda.js: manual curto.

## Etapa 7 — Conferir com o contador
- Tela `js/telas/conferencia.js` (perm folha + ver salário, grupo PAGAMENTOS) e `js/conferencia.js` (regras de comparação).
- Lê PDFs de recibos (pdfrec.lerRubricas), calcula a folha da competência e compara por pessoa. Sem mudança de regras/dados.

## Etapa 8 — Início com 3 modelos e versão
- `js/painel.js` carrega os dados (cada bloco só se a pessoa tem permissão); `js/telas/inicio.js` tem modelos A/B/C; escolha em localStorage `rh_dash_modelo`.
- Versão: `js/versao.js` (VERSAO) + `versao.json` na raiz; app.js compara e avisa se há versão nova. Sempre trocar os dois juntos.
