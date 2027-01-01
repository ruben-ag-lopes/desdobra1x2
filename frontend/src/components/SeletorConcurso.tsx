import { formatDate } from "../format";

type Concurso = { concurso: string; data_sorteio: string };

interface Props {
  sorteio: (Concurso & { anterior: Concurso | null }) | null;
  valor?: string;
  escolher: (valor: string) => void;
  disabled: boolean;
}

export function SeletorConcurso({ sorteio, valor, escolher, disabled }: Props) {
  if (!sorteio) return null;
  const concursos: Concurso[] = [sorteio];
  if (sorteio.anterior && sorteio.anterior.concurso !== sorteio.concurso) {
    concursos.push(sorteio.anterior);
  }
  return (
    <label className="seletor-concurso">
      Concurso
      <select value={valor ?? ""} onChange={(e) => escolher(e.target.value)} disabled={disabled}>
        {!valor && <option value="" disabled>Seleciona novamente o concurso</option>}
        {concursos.map((c) => (
          <option key={c.concurso} value={c.concurso}>
            {c.concurso.split(" - ")[0]} · {formatDate(c.data_sorteio)}
          </option>
        ))}
      </select>
    </label>
  );
}
