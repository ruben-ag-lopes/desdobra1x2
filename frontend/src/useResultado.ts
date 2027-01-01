import { useEffect, useState } from "react";
import { mensagemErro } from "./format";

type Resultado = { data_prevista?: string | null; premios: unknown[] };

export function useResultado<G extends string, T extends Resultado>(game: G, consultar: (game: G) => Promise<T>) {
  const [resultado, setResultado] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let loading = false;
    let timer: number;

    async function atualizar() {
      if (loading || document.hidden) return;
      window.clearTimeout(timer);
      loading = true;
      let delay = 60_000;
      try {
        const novo = await consultar(game);
        if (!active) return;
        setResultado(novo);
        setErro(null);
        if (!novo.data_prevista && novo.premios.length) delay = 15 * 60_000;
      } catch (error) {
        if (active) setErro(mensagemErro(error));
      } finally {
        loading = false;
        if (active) timer = window.setTimeout(atualizar, delay);
      }
    }

    void atualizar();
    document.addEventListener("visibilitychange", atualizar);
    return () => {
      active = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", atualizar);
    };
  }, [game, consultar]);

  return [resultado, erro] as const;
}
