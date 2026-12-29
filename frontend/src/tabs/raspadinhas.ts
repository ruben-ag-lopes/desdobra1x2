export const noticias = [
  {
    premio: "2026-12-19",
    publicacao: "2026-12-22",
    euros: 100000,
    local: "Braga",
    raspadinha: "Boas Festas",
    preco: 5,
    resumo: "A Papelaria Rubrica, em Lomar, vendeu o bilhete com o prémio máximo.",
    fonte: "O MINHO",
    url: "https://ominho.pt/homem-ganha-100-mil-euros-na-raspadinha-em-braga-nao-havia-melhor-prenda-de-natal/",
  },
  {
    premio: "2026-11-16",
    publicacao: "2026-11-17",
    euros: 30000,
    local: "Lousã",
    raspadinha: null,
    preco: 3,
    resumo: "O bilhete premiado foi vendido no Café das Bombas.",
    fonte: "Diário de Coimbra",
    url: "https://www.diariocoimbra.pt/2026/11/17/cafe-da-lousa-da-premio-de-30-mil-euros-com-raspadinha-de-tres-euros/",
  },
];

export function noticiasRecentes(agora: Date, artigos = noticias) {
  const hoje = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Lisbon" }).format(agora);
  const limite = Date.parse(hoje) - 60 * 86400000;
  return artigos
    .filter((n) => n.euros >= 10000 && n.publicacao <= hoje && n.premio <= hoje && Date.parse(n.premio) > limite)
    .sort((a, b) => b.premio.localeCompare(a.premio));
}
