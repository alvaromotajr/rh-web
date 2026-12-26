import { h } from "../util.js";

// Manual curto do sistema online. Blocos pequenos, um assunto por bloco.
const BLOCOS = [
  ["🚀 Primeiros passos", [
    "Entre com seu e-mail e senha. Se esquecer, clique em “Esqueci a senha”.",
    "O menu à esquerda só mostra o que você tem permissão para usar.",
    "Se uma tela não aparecer, peça ao administrador em Usuários.",
    "Se o site parecer desatualizado, aperte Ctrl+F5. Se continuar, abra numa janela anônima."]],
  ["📅 Rotina do mês (ordem sugerida)", [
    "1. Faltas, horas extras, férias, atestados: lance durante o mês.",
    "2. Vale transporte e vale refeição: gere e confira.",
    "3. Avaliação mensal (encarregadas).",
    "4. Adiantamento: gere a lista no dia certo.",
    "5. Folha de pagamento: escolha a empresa e confira os avisos.",
    "6. Pagamento de salário: crie a lista, importe os recibos do contador (PDF) e baixe o Excel.",
    "7. Faça o Backup toda semana."]],
  ["👥 Funcionários e cadastros", [
    "Funcionários: criar, editar, desligar. O salário só aparece para quem pode ver salário.",
    "Cadastros: cargos, empresas, unidades e turnos.",
    "Alterar cargo/salário: registra a mudança e guarda o histórico. Dá para desfazer a última de cada pessoa.",
    "Reajuste em lote (dissídio): veja a prévia antes de aplicar."]],
  ["➖ Lançamentos", [
    "Faltas, horas extras, férias, VT e VR: escolha a pessoa, lance e salve.",
    "O sistema avisa se algo parece errado (afastado, férias no período etc.). Leia antes de confirmar.",
    "Banco de horas: para quem não recebe hora extra. Crédito soma, débito subtrai. Dá para baixar o controle do mês em Excel.",
    "Calculadora de HE: só para conta rápida, não grava nada."]],
  ["💰 Pagamentos", [
    "Folha: uma empresa por vez. Baixa Excel e PDF.",
    "Adiantamento: lista por data de pagamento.",
    "Pagamento de salário: ajuda de custo, descontos e valor total. Aba Recibos gera os recibos em Excel.",
    "Antecipações: 13º, férias etc. Podem ser descontadas em parcelas.",
    "PLR: vem das avaliações mensais. Os critérios só o administrador muda.",
    "13º: Previsto, 1ª e 2ª parcela. Dá para ler os PDFs do contador e preencher sozinho.",
    "Simulação de rescisão: confira sempre com a contabilidade antes de pagar."]],
  ["🧩 Outros", [
    "Organograma por unidade, com desenho para baixar.",
    "Mensagens: aniversário e confirmação de férias. O site não envia e-mail sozinho: abre o WhatsApp, abre o e-mail pronto ou copia o texto.",
    "Contrato de experiência: avisa os que vencem em 10 dias.",
    "Relatórios: cesta de Natal, day off, Fonseca e Lifecard.",
    "Parâmetros: valores que mudam (INSS, IRRF, VR etc.). Só o administrador altera."]],
  ["🔒 Segurança", [
    "Não compartilhe sua senha.",
    "Nunca coloque no GitHub arquivos com CPF ou salários (rh.db, rh_dados*.json, backups).",
    "Depois de importar um arquivo de dados, apague-o do computador.",
    "Faça o backup toda semana e guarde fora do GitHub."]],
];

export async function render(el) {
  el.append(h("h2", {}, "Ajuda"), h("p", { class: "mudo" }, "Clique em um assunto para abrir."));
  BLOCOS.forEach(([t, itens], i) => el.append(h("details", { class: "caixa", open: i === 0 }, h("summary", {}, h("b", {}, t)), h("ul", {}, itens.map(x => h("li", { style: "margin:6px 0" }, x))))));
}
