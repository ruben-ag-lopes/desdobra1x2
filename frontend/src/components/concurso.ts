type Sorteio = { concurso: string; anterior: { concurso: string } | null };

export function concursoDisponivel(sorteio: Sorteio | null, escolha: string) {
  if (!escolha) return sorteio?.concurso;
  return [sorteio?.concurso, sorteio?.anterior?.concurso].includes(escolha) ? escolha : undefined;
}
