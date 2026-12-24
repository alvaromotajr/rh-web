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
