import type {
  Competition,
  ConferirBilheteResponse,
  ConferirCodigoResponse,
  ConferirResponse,
  Criteria,
  DesdobramentoResponse,
  Draw,
  FixtureInfo,
  FootballGame,
  FrequenciaResponse,
  LotteryTicket,
  MatchInput,
  ModelCriteria,
  Multipliers,
  ResultProbabilities,
  ResumoResponse,
  UltimoBilhete,
  UltimoCodigo,
  UltimoConcursoTotobola,
  UltimoSorteio,
} from "./types";

// Backend URL. Default: localhost in development, same domain in production (Vercel Services
// routes /api to the backend). Set VITE_API_URL when the API lives elsewhere (e.g. Render).
const BASE_URL = import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://localhost:8000" : "");

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const resp = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`${resp.status}: ${body}`);
  }
  return resp.json();
}

export function acessoRaspadinha(senha: string, signal: AbortSignal) {
  return request<{ instrucoes: string; formato: object }>("/api/raspadinhas/acesso", {
    method: "POST",
    headers: { Authorization: "Bearer " + encodeURIComponent(senha) },
    cache: "no-store",
    redirect: "error",
    signal,
  });
}

export function getCatalogoRaspadinhas(): Promise<import("../tabs/catalogoRaspadinhas").CatalogoRaspadinhas | null> {
  return request("/api/raspadinhas/catalogo");
}

export function getTotobolaDraws(): Promise<Draw[]> {
  return request("/api/totobola/draws");
}

export function getContestMatches(contestId: string): Promise<FixtureInfo[]> {
  return request(`/api/totobola/draws/${contestId}/matches`);
}

export function getUltimoConcursoTotobola(game: "totobola" | "totobola_extra"): Promise<UltimoConcursoTotobola> {
  return request(`/api/totobola/${game}/ultimo-concurso`);
}

export function getCriterios(modelos: string[]): Promise<ModelCriteria[]> {
  return request(`/api/totobola/criterios?modelos=${encodeURIComponent(modelos.join(","))}`);
}

export function postCriterios(matches: MatchInput[]): Promise<ModelCriteria[]> {
  return request("/api/totobola/criterios", { method: "POST", body: JSON.stringify(matches) });
}

export function postDesdobramento(
  matches: MatchInput[],
  n_apostas: number,
  draw?: { concurso: string; data_sorteio: string | null },
  criteria: Criteria = { multiplicadores: {}, pesosAntigos: {}, partilhas: {} },
  apenasProbabilidades = false,
): Promise<DesdobramentoResponse> {
  return request("/api/totobola/desdobramento", {
    method: "POST",
    body: JSON.stringify({
      matches,
      n_apostas,
      concurso: draw?.concurso,
      data_sorteio: draw?.data_sorteio,
      multiplicadores: criteria.multiplicadores,
      pesos_antigos: criteria.pesosAntigos,
      apenas_probabilidades: apenasProbabilidades,
    }),
  });
}

export function getResumoDisponivel(): Promise<{ disponivel: boolean }> {
  return request("/api/totobola/resumo-disponivel");
}

export function postResumo(probabilities: ResultProbabilities[], n_apostas: number): Promise<ResumoResponse> {
  return request("/api/totobola/resumo", {
    method: "POST",
    body: JSON.stringify({ probabilities, n_apostas }),
  });
}

export function postFeedback(mensagem: string, contacto?: string, empresa?: string): Promise<{ status: string }> {
  return request("/api/feedback", {
    method: "POST",
    body: JSON.stringify({ mensagem, contacto: contacto || undefined, empresa: empresa || undefined }),
  });
}

export function getLotteryDraw(game: "totoloto" | "euromilhoes" | "eurodreams"): Promise<Draw | null> {
  return request(`/api/lotteries/${game}/draw`);
}

export function getUltimoSorteio(game: "totoloto" | "euromilhoes" | "eurodreams"): Promise<UltimoSorteio> {
  return request(`/api/lotteries/${game}/ultimo-sorteio`);
}

export function getFrequencia(game: "totoloto" | "euromilhoes" | "eurodreams" | "lotaria_classica" | "lotaria_popular"): Promise<FrequenciaResponse> {
  return request(`/api/lotteries/${game}/frequencia`);
}

export function generateLotteryTickets(
  game: "totoloto" | "euromilhoes" | "eurodreams",
  count: number,
): Promise<{ tickets: LotteryTicket[] }> {
  return request(`/api/lotteries/${game}/generate`, {
    method: "POST",
    body: JSON.stringify({ count }),
  });
}

export function conferirAposta(
  game: "totoloto" | "euromilhoes" | "eurodreams",
  aposta: string,
  concurso?: string,
): Promise<ConferirResponse> {
  return request(`/api/lotteries/${game}/conferir`, {
    method: "POST",
    body: JSON.stringify({ aposta, concurso }),
  });
}

export type TicketGame = "lotaria_classica" | "lotaria_popular";

export function getUltimoBilhete(game: TicketGame): Promise<UltimoBilhete> {
  return request(`/api/lotteries/${game}/ultimo-bilhete`);
}

export function conferirBilhete(game: TicketGame, bilhete: string, concurso?: string): Promise<ConferirBilheteResponse> {
  return request(`/api/lotteries/${game}/conferir-bilhete`, {
    method: "POST",
    body: JSON.stringify({ bilhete, concurso }),
  });
}

export function sugerirBilhete(game: TicketGame): Promise<{ bilhete: string }> {
  return request(`/api/lotteries/${game}/sugerir-bilhete`, { method: "POST" });
}

export type CodeGame = "m1lhao" | "chuva_milionarios";

export function getUltimoCodigo(game: CodeGame): Promise<UltimoCodigo> {
  return request(`/api/lotteries/${game}/ultimo-codigo`);
}

export function conferirCodigo(game: CodeGame, codigo: string, concurso?: string): Promise<ConferirCodigoResponse> {
  return request(`/api/lotteries/${game}/conferir-codigo`, {
    method: "POST",
    body: JSON.stringify({ codigo, concurso }),
  });
}

export function getCompeticoes(): Promise<Competition[]> {
  return request("/api/futebol/competicoes");
}

export function getJogos(
  filters: { competicao?: string; q?: string; dias?: number },
  multiplicadores: Multipliers = {},
): Promise<FootballGame[]> {
  const params = new URLSearchParams();
  if (filters.competicao) params.set("competicao", filters.competicao);
  if (filters.q) params.set("q", filters.q);
  if (filters.dias) params.set("dias", String(filters.dias));
  if (Object.keys(multiplicadores).length > 0) params.set("criterios", JSON.stringify(multiplicadores));
  return request(`/api/futebol/jogos?${params}`);
}
