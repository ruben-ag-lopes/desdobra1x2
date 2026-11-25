// A box is done, and the focus can move on, with two digits, or with one digit that a second one could never extend
// within the game's range (e.g. "5" when numbers go up to 49: 50 and above don't exist).
export function caixaCompleta(valor: string, max: number): boolean {
  return valor.length === 2 || (valor.length === 1 && Number(valor) * 10 > max);
}

// "3 4 6 7 8 + 1" from the number boxes: the first `numeros` boxes are the numbers, the rest the extra ones.
export function montarAposta(valores: string[], numeros: number): string {
  return `${valores.slice(0, numeros).join(" ")} + ${valores.slice(numeros).join(" ")}`;
}
