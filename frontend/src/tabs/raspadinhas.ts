export const noticias = [
  {
    premio: "2026-11-10",
    publicacao: "2026-11-10",
    euros: 30000,
    local: "Fafe",
    raspadinha: "Natal Mágico",
    preco: 3,
    resumo: "O prémio saiu no Café Académico.",
    fonte: "O MINHO",
    url: "https://ominho.pt/mulher-ganha-30-mil-euros-na-raspadinha-em-fafe-viu-que-tinha-premio-mas-nao-se-apercebeu-do-valor/",
  },
  {
    premio: "2026-11-14",
    publicacao: "2026-11-16",
    euros: 504000,
    local: "Leiria",
    raspadinha: "Mega Pé-De-Meia",
    preco: 10,
    resumo: "O bilhete vendido no minimercado Aurélio e Amália dá direito a 3 000 € por mês durante 14 anos.",
    fonte: "Região de Leiria",
    url: "https://www.regiaodeleiria.pt/2026/11/raspadinha-com-premio-de-meio-milhao-de-euros-vendida-em-leiria/",
  },
  {
    premio: "2026-11-26",
    publicacao: "2026-12-02",
    euros: 100000,
    local: "Tomar",
    raspadinha: "50X",
    preco: 5,
    resumo: "A papelaria Clipneto vendeu o bilhete premiado.",
    fonte: "Tomar na Rede",
    url: "https://tomarnarede.pt/destaque/comprou-raspadinha-de-5-euros-e-ganhou-100-mil/",
  },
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
