export interface CatalogoRaspadinhas {
  consulta: string;
  fonte: string;
  jogos: { numero: number; nome: string; preco?: number | null }[];
}

export const catalogo = {
  consulta: "2026-12-30",
  fonte: "https://www.jogossantacasa.pt/web/JogarLotInst/",
  jogos: [
    { numero: 673, nome: "Fortuna", preco: 15 },
    { numero: 709, nome: "Fortuna", preco: 15 },
    { numero: 677, nome: "100X", preco: 10 },
    { numero: 671, nome: "Extra!", preco: 10 },
    { numero: 693, nome: "Feliz Natal", preco: 10 },
    { numero: 687, nome: "Mega Pé-De-Meia", preco: 10 },
    { numero: 675, nome: "Rápido € 1000", preco: 10 },
    { numero: 669, nome: "50X", preco: 5 },
    { numero: 682, nome: "7 dos Reis", preco: 5 },
    { numero: 697, nome: "Boas Festas", preco: 5 },
    { numero: 722, nome: "Outono Fantástico", preco: 5 },
    { numero: 691, nome: "Rápido € 500", preco: 5 },
    { numero: 644, nome: "Raspadinha 30 Anos", preco: 5 },
    { numero: 716, nome: "Super 7-11-21", preco: 5 },
    { numero: 661, nome: "Super Pé-De-Meia", preco: 5 },
    { numero: 679, nome: "Super Recompensa", preco: 5 },
    { numero: 674, nome: "Super Roda de Prémios", preco: 5 },
    { numero: 701, nome: "Natal Mágico", preco: 3 },
    { numero: 678, nome: "Números da Sorte", preco: 3 },
    { numero: 645, nome: "Pé-De-Meia", preco: 3 },
    { numero: 703, nome: "Pé-De-Meia", preco: 3 },
    { numero: 694, nome: "Puzzle de Prémios", preco: 3 },
    { numero: 692, nome: "Recompensa", preco: 3 },
    { numero: 72001, nome: "Recompensa", preco: 3 },
    { numero: 72401, nome: "2027 Ano para Ganhar", preco: 2 },
    { numero: 667, nome: "20X", preco: 2 },
    { numero: 685, nome: "20X", preco: 2 },
    { numero: 686, nome: "7-11-21", preco: 2 },
    { numero: 683, nome: "Aranha da Sorte", preco: 2 },
    { numero: 714, nome: "Dia das Bruxas", preco: 2 },
    { numero: 681, nome: "Grande Sorte com Bónus", preco: 2 },
    { numero: 698, nome: "Joker", preco: 2 },
    { numero: 712, nome: "Joker", preco: 2 },
    { numero: 695, nome: "Presentes de Natal", preco: 2 },
    { numero: 696, nome: "Verão Fantástico", preco: 2 },
    { numero: 699, nome: "10 Anos 10X", preco: 1 },
    { numero: 704, nome: "Árvore do Dinheiro", preco: 1 },
    { numero: 689, nome: "Doce Natal", preco: 1 },
    { numero: 702, nome: "Hora de Ganhar", preco: 1 },
  ],
};

const precos = new Map(catalogo.jogos.map((jogo) => [jogo.numero, jogo.preco]));

export function porPreco(jogos: CatalogoRaspadinhas["jogos"]) {
  return jogos
    .map((jogo) => ({ ...jogo, preco: jogo.preco ?? precos.get(jogo.numero) }))
    .sort((a, b) => (b.preco ?? 0) - (a.preco ?? 0) || a.nome.localeCompare(b.nome, "pt-PT") || a.numero - b.numero);
}
