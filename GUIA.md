# RH online — Etapas 1 e 2 (passo a passo)

Etapa 1 inclui: login, Funcionários, Cadastros (cargos, empresas, unidades, turnos), Usuários e Importar dados.

## 1. Criar o projeto no Firebase (grátis)
1. Entre em https://console.firebase.google.com e clique em **Adicionar projeto**.
2. Nome sugerido: `rh-web` (use um projeto NOVO, separado do Financeiro).
3. Pode desligar o Google Analytics. Clique em **Criar projeto**.

## 2. Ligar login e banco de dados
1. Menu **Authentication** → **Vamos começar** → **E-mail/senha** → ligar → Salvar.
2. Menu **Firestore Database** → **Criar banco de dados** → local `southamerica-east1 (São Paulo)` → modo **produção** → Criar.
3. Na aba **Regras**: apague tudo, cole o conteúdo do arquivo `firestore.rules`, troque `COLE_SEU_EMAIL_AQUI` pelo SEU e-mail e clique em **Publicar**.
4. Em **Authentication → Usuários → Adicionar usuário**: crie o SEU login (o mesmo e-mail das regras) com uma senha forte.

## 3. Conectar o site ao projeto
1. **Configurações do projeto** (engrenagem) → **Seus apps** → ícone **</>** (Web) → registre o app (nome `rh-web`, sem Hosting).
2. Copie os valores de `firebaseConfig` e cole em `js/config.js`.

## 4. Publicar no GitHub Pages
1. Crie um repositório novo no GitHub, por exemplo `rh_web`.
2. Envie **todos os arquivos desta pasta** (o `.gitignore` já ajuda a não subir `rh.db` nem `rh_dados.json`).
3. **Settings → Pages** → Source: `main` / `(root)` → Save. O link aparece em alguns minutos.
4. No Firebase: **Authentication → Configurações → Domínios autorizados** → adicionar `SEUUSUARIO.github.io`.

## 5. Trazer os dados do sistema antigo
1. Com o arquivo `exportar_rh.py` (enviado à parte, não vai para o GitHub), rode: `python exportar_rh.py caminho\do\rh.db` (gera `rh_dados.json` ao lado do rh.db).
2. No site, entre com seu e-mail → **Importar dados** → escolha o `rh_dados.json` → **Importar agora**.
3. Confira em **Funcionários**. Depois **apague** o `rh_dados.json` (tem CPF e salários).

## 6. Liberar as outras pessoas (até 8)
Menu **Usuários → Novo usuário**: nome, e-mail, senha provisória, o que pode ver e quais unidades.

## Segurança
- Nunca coloque `rh.db` nem `rh_dados.json` no GitHub.
- O site é público, mas os dados só abrem com login liberado; as regras bloqueiam o resto.
- Salários ficam separados e só aparecem para quem tem “Pode ver salários”.
- Use senhas fortes. Para tirar o acesso de alguém: Usuários → desmarcar “Usuário ativo”.
- Faça backup: Firebase → Firestore → Importar/Exportar (ou peça a próxima etapa de backup automático).

---
## ATUALIZAÇÃO — Etapa 2 (faltas, horas extras, férias, atestados, VT e VR)
1. **Regras novas:** Firebase → Firestore → Regras → apague tudo, cole o `firestore.rules` desta pasta (seu e-mail já está nele) → **Publicar**.
2. **Arquivos:** no GitHub, **Add file → Upload files**, arraste o conteúdo da pasta (index.html, css, js, …) e confirme. **NÃO envie o `js/config.js`** (o seu já está certo; o do zip vem sem ele).
3. Espere 2 minutos e abra o site com **Ctrl + F5**.
4. **Dados antigos:** em **Importar dados**, escolha o `rh_dados_etapa2.json` (só traz faltas, horas extras, férias, atestados, VT, VR, afastamentos e parâmetros; não mexe nos funcionários). Depois **apague o arquivo** (tem dados de saúde).
5. **Usuários:** em Usuários, edite cada pessoa e marque as novas permissões (Faltas, Horas extras, Férias, Atestados, VT, VR). Como administrador você já vê tudo.

## ATUALIZAÇÃO — Etapa 3 (folha, adiantamento, pagamento de salário, recibos, antecipações)
1. No GitHub: **Add file → Upload files**, arraste o **conteúdo** da pasta `rh_online` (não o zip). Não suba o `js/config.js` (o zip já vem sem ele; o seu continua igual).
2. No Firebase → Firestore → **Regras**: cole o novo `firestore.rules` (confira que seu e-mail de administrador continua nele) e **Publicar**.
3. Entre no site → **Importar dados** → escolha **rh_dados_etapa3.json** → Importar. Depois **apague** esse arquivo do computador.
4. **Usuários**: marque as novas permissões (Folha, Adiantamento, Pagamento, Antecipações) e “Pode ver salário” para quem for usar.
5. Aperte Ctrl+F5 no site para carregar a versão nova.
Observações: o PLR da folha é lançado à mão por enquanto (dentro da tela Folha); o cálculo automático vem com as avaliações na próxima etapa.

## ATUALIZAÇÃO — Etapa 4A (avaliação, PLR, 13º, afastamentos, parâmetros)
1. GitHub: **Add file → Upload files** com o **conteúdo** da pasta `rh_online` (não o zip; o seu `js/config.js` fica como está).
2. Firebase → Firestore → **Regras**: cole o novo `firestore.rules` (confira seu e-mail de administrador) e **Publicar**.
3. No site: **Importar dados** → `rh_dados_etapa4a.json` → Importar. Depois apague o arquivo.
4. **Usuários**: marque as permissões novas (Avaliação mensal, PLR, 13º, Afastamentos). Para encarregadas use o perfil “Encarregada (só avaliação mensal)” e marque a unidade delas.
5. Ctrl+F5.
Obs.: nos meses de PLR (outubro e março) a folha já vem com o PLR calculado pelas avaliações.

## Etapa 4B (organograma, mensagens, backup)
1. Suba o **conteúdo** da pasta rh_online no GitHub (não o zip). Não troque o `js/config.js`.
2. Publique o `firestore.rules` novo no Firebase.
3. Importe `rh_dados_etapa4b.json` em **Importar dados** e depois **apague o arquivo**.
4. Em **Usuários**, marque as permissões **Organograma** e **Mensagens**.
5. Ctrl+F5.

Obs.: o site não envia e-mail sozinho. Ele abre WhatsApp, abre o e-mail pronto ou copia o texto com a tabela.
Backup: menu **Backup** baixa um arquivo com tudo. Faça toda semana. Guarde fora do GitHub.

## Etapa 5 (rescisão, banco de horas, contrato, relatórios, calculadora, cargo/salário)
1. Suba o **conteúdo** da pasta rh_online no GitHub (não o zip). Não troque o `js/config.js`.
2. Publique o `firestore.rules` novo no Firebase.
3. Importe `rh_dados_etapa5.json` em **Importar dados** e depois **apague o arquivo**.
4. Em **Usuários**, marque as novas permissões: Simulação de rescisão, Alterar cargo/salário, Banco de horas, Contrato de experiência, Relatórios, Calculadora.
5. Ctrl+F5.

Obs.: o Excel da rescisão sai com valores prontos (sem fórmulas). Os parâmetros novos (INSS/IRRF da rescisão, encargos da HE, valor do Lifecard) aparecem em Parâmetros.

## Etapa 6 (PDFs do contador e Ajuda)
1. Suba o **conteúdo** da pasta rh_online no GitHub (não o zip). Não troque o `js/config.js`.
2. Não precisa importar dados nem mudar o `firestore.rules`.
3. Ctrl+F5 (se não atualizar, janela anônima ou limpar o cache).

Novidades: ler PDFs do 13º (tela 13º salário, parcelas), importar recibos mensais do contador (Pagamento de salário, aba Lista) e tela ❓ Ajuda.
Os PDFs são lidos no seu computador; nada é enviado para fora. É preciso internet para carregar o leitor de PDF.

## 🔎 Conferir com o contador
Pagamentos → Conferir com o contador. Escolha a competência, envie o PDF do contador. Mostra por pessoa o que está diferente. Diferença nem sempre é erro (proporcional, férias). Dá para baixar as divergências em Excel.

## 🏠 Início com 3 modelos + versão
No Início, cada pessoa escolhe o modelo (Executivo, Central de alertas, Pessoas e números). A escolha fica salva no navegador dela.
No menu aparece a versão. Se estiver velha, avisa para apertar Ctrl+F5.
**Ao publicar uma atualização:** troque a versão em `js/versao.js` e em `versao.json` (mesmo texto).
