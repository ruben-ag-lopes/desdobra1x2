import type { ConferenciaRaspadinha } from "../api/types";

type Sessao = {
  prompt: (mensagens: object[], opcoes: { responseConstraint: object; signal: AbortSignal }) => Promise<string>;
  destroy: () => void;
};
type Modelo = {
  availability: (opcoes: object) => Promise<string>;
  create: (opcoes: object) => Promise<Sessao>;
};

function modelo() {
  return (globalThis as typeof globalThis & { LanguageModel?: Modelo }).LanguageModel;
}

// A API exige um idioma suportado para o pedido. A regra é transcrita da fotografia.
const opcoes = {
  expectedInputs: [{ type: "text", languages: ["en"] }, { type: "image" }],
  expectedOutputs: [{ type: "text", languages: ["en"] }],
};

export async function suportaImagem() {
  const ia = modelo();
  return !!ia && ["available", "downloadable", "downloading"].includes(await ia.availability(opcoes).catch(() => ""));
}

export function validarLeitura(valor: unknown): ConferenciaRaspadinha {
  const duvida: ConferenciaRaspadinha = {
    estado: "inconclusivo", regra: "", premios: [], total_centimos: null,
    observacao: "Confirma que o bilhete inteiro, as instruções e todas as zonas raspadas estão legíveis.",
  };
  if (!valor || typeof valor !== "object") return duvida;
  const dados = valor as Record<string, unknown>;
  const { estado, regra, observacao, premios } = dados;
  if (dados.completa !== true || dados.instrucoes_legiveis !== true || dados.areas_legiveis !== true ||
      typeof regra !== "string" || !regra.trim() || typeof observacao !== "string" || !observacao.trim() ||
      !Array.isArray(premios) || premios.length > 100 || (estado !== "premio" && estado !== "sem_premio")) return duvida;
  let total = 0;
  for (const p of premios) {
    if (!p || typeof p.motivo !== "string" || !p.motivo.trim() || !Number.isSafeInteger(p.centimos) ||
        p.centimos <= 0) return duvida;
    total += p.centimos;
  }
  if (!Number.isSafeInteger(total) || total !== dados.total_centimos || (estado === "premio") !== (total > 0)) {
    return duvida;
  }
  return { estado, regra, observacao, premios, total_centimos: total };
}

export async function analisarLocalmente(
  imagem: HTMLCanvasElement,
  acesso: { instrucoes: string; formato: object },
  signal: AbortSignal,
) {
  const ia = modelo();
  if (!ia) throw new Error("IA local indisponível.");
  const sessao = await ia.create({ ...opcoes, signal });
  try {
    const texto = await sessao.prompt([{
      role: "user", content: [{ type: "text", value: acesso.instrucoes }, { type: "image", value: imagem }],
    }], { responseConstraint: acesso.formato, signal });
    return validarLeitura(JSON.parse(texto));
  } finally {
    sessao.destroy();
  }
}
