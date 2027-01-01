import { Camera, ScanLine, Trash2, Undo2 } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { acessoRaspadinha } from "../api/client";
import type { ConferenciaRaspadinha } from "../api/types";
import { mensagemErro } from "../format";
import { prepararFotografia } from "./fotografia";

import { analisarLocalmente, suportaImagem } from "./leituraLocal";

type Acesso = Awaited<ReturnType<typeof acessoRaspadinha>>;

const euros = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" });
type Ponto = { x: number; y: number };
type Zona = { inicio: Ponto; fim: Ponto };

function ponto(e: PointerEvent<HTMLCanvasElement>): Ponto {
  const tela = e.currentTarget;
  const caixa = tela.getBoundingClientRect();
  return {
    x: ((e.clientX - caixa.left) * tela.width) / caixa.width,
    y: ((e.clientY - caixa.top) * tela.height) / caixa.height,
  };
}

function Leitura({ resultado }: { resultado: ConferenciaRaspadinha }) {
  return (
    <div className="foto-resultado" role="status">
      <h4>
        {resultado.estado === "premio" && resultado.total_centimos !== null
          ? `Possível prémio de ${euros.format(resultado.total_centimos / 100)}`
          : resultado.estado === "sem_premio" ? "Não foi identificado prémio" : "Leitura inconclusiva"}
      </h4>
      {resultado.regra && <p><strong>Regra lida no bilhete</strong> · {resultado.regra}</p>}
      <p>{resultado.observacao}</p>
      {resultado.premios.length > 0 && (
        <ul>
          {resultado.premios.map((premio, i) => (
            <li key={i}>{premio.motivo} · <strong>{euros.format(premio.centimos / 100)}</strong></li>
          ))}
        </ul>
      )}
      <p><strong>Guarda o bilhete original.</strong> A IA pode enganar-se. Confirma o resultado num ponto de venda dos Jogos Santa Casa.</p>
    </div>
  );
}

export function ConferirRaspadinha() {
  const [acesso, setAcesso] = useState<Acesso | null>(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const pedido = useRef<AbortController | null>(null);
  useEffect(() => () => pedido.current?.abort(), []);

  if (acesso) return <Conferencia acesso={acesso} bloquear={() => setAcesso(null)} />;
  return (
    <section className="conferir-raspadinha">
      <h3><ScanLine aria-hidden /> Conferir por fotografia · Acesso reservado</h3>
      <p className="hint">A fotografia fica no dispositivo. Requer um navegador com IA local para imagens.
        O primeiro uso pode exigir o descarregamento do modelo.</p>
      <form className="foto-acoes" onSubmit={async (e) => {
        e.preventDefault();
        if (ocupado) return;
        const form = e.currentTarget;
        const senha = String(new FormData(form).get("senha"));
        form.reset();
        const controlo = new AbortController();
        pedido.current = controlo;
        setOcupado(true);
        setErro("");
        try {
          const dados = await acessoRaspadinha(senha, controlo.signal);
          if (!await suportaImagem()) {
            setErro("Este dispositivo não suporta a leitura local de imagens. Experimenta o Chrome num computador compatível.");
          } else if (!controlo.signal.aborted) setAcesso(dados);
        } catch (e) {
          if (!controlo.signal.aborted) setErro(e instanceof Error && e.message.startsWith("429:")
            ? "Demasiadas tentativas. Tenta novamente mais tarde." : mensagemErro(e));
        } finally {
          if (!controlo.signal.aborted) setOcupado(false);
        }
      }}>
        <input aria-label="Palavra-passe" name="senha" required type="password" maxLength={256}
          placeholder="Palavra-passe" autoComplete="off" disabled={ocupado} />
        <button type="submit" disabled={ocupado}>{ocupado ? "A verificar…" : "Desbloquear"}</button>
      </form>
      {erro && <p role="alert">{erro}</p>}
    </section>
  );
}

function Conferencia({ acesso, bloquear }: { acesso: Acesso; bloquear: () => void }) {
  const ficheiro = useRef<HTMLInputElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const pedido = useRef<AbortController | null>(null);
  const [foto, setFoto] = useState<HTMLCanvasElement | null>(null);
  const [zonas, setZonas] = useState<Zona[]>([]);
  const [selecao, setSelecao] = useState<Zona | null>(null);
  const [aceite, setAceite] = useState(false);
  const [estado, setEstado] = useState<"preparar" | "analisar" | null>(null);
  const [erro, setErro] = useState("");
  const [resultado, setResultado] = useState<ConferenciaRaspadinha | null>(null);

  useEffect(() => () => pedido.current?.abort(), []);

  useEffect(() => {
    const ctx = tela.current?.getContext("2d");
    if (!foto || !ctx) return;
    ctx.drawImage(foto, 0, 0);
    ctx.fillStyle = "#101010";
    for (const { inicio, fim } of selecao ? [...zonas, selecao] : zonas) {
      ctx.fillRect(inicio.x, inicio.y, fim.x - inicio.x, fim.y - inicio.y);
    }
  }, [foto, zonas, selecao]);

  function limpar() {
    pedido.current?.abort();
    setFoto(null);
    setZonas([]);
    setSelecao(null);
    setAceite(false);
    setResultado(null);
    setErro("");
    setEstado(null);
  }

  async function escolher(file: File) {
    limpar();
    const controlo = new AbortController();
    pedido.current = controlo;
    setEstado("preparar");
    try {
      const imagem = await prepararFotografia(file);
      if (!controlo.signal.aborted) setFoto(imagem);
    } catch (e) {
      if (!controlo.signal.aborted) setErro(mensagemErro(e));
    } finally {
      if (!controlo.signal.aborted) setEstado(null);
    }
  }

  async function analisar() {
    if (!tela.current || !aceite || estado || selecao) return;
    const controlo = new AbortController();
    pedido.current = controlo;
    setEstado("analisar");
    setErro("");
    try {
      const leitura = await analisarLocalmente(tela.current, acesso, controlo.signal);
      if (!controlo.signal.aborted) setResultado(leitura);
    } catch {
      if (!controlo.signal.aborted) {
        setErro("Não foi possível concluir a leitura local. Verifica a disponibilidade da IA no navegador.");
      }
    } finally {
      if (!controlo.signal.aborted) setEstado(null);
    }
  }

  return (
    <section className="conferir-raspadinha" aria-labelledby="foto-titulo">
      <h3 id="foto-titulo"><ScanLine aria-hidden /> Conferir por fotografia</h3>
      <p>
        Fotografa <strong>a raspadinha inteira, incluindo as instruções</strong> e os quatro cantos.
        Mostra todas as zonas de jogo e de bónus já raspadas, sem reflexos.
      </p>
      <p className="hint">
        <strong>Tapa os códigos de validação, de barras e QR antes de fotografar.</strong>{" "}
        A imagem e o resultado ficam apenas na memória deste dispositivo. A leitura de texto em português é experimental.{" "}
        <a href="/privacidade.html" target="_blank" rel="noopener noreferrer">Privacidade</a>
      </p>
      <input hidden ref={ficheiro} type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) void escolher(file);
      }} />
      {foto && (
        <>
          {!resultado && <p className="hint">Para ocultar um código, arrasta o dedo ou o rato sobre a imagem. Podes tapar várias zonas.</p>}
          <canvas ref={tela} width={foto.width} height={foto.height} aria-label="Pré-visualização da fotografia"
            onPointerDown={(e) => {
              if (!e.isPrimary || estado || resultado) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setAceite(false);
              setSelecao({ inicio: ponto(e), fim: ponto(e) });
            }}
            onPointerMove={(e) => {
              if (selecao && e.isPrimary) setSelecao({ ...selecao, fim: ponto(e) });
            }}
            onPointerUp={(e) => {
              if (!selecao || !e.isPrimary) return;
              const fim = ponto(e);
              const { inicio } = selecao;
              if (Math.abs(inicio.x - fim.x) > 2 && Math.abs(inicio.y - fim.y) > 2) {
                setZonas([...zonas, { inicio, fim }]);
              }
              setSelecao(null);
            }}
            onPointerCancel={() => setSelecao(null)}
          />
          {!resultado && zonas.length > 0 && (
            <div className="foto-acoes">
              <button disabled={!!estado} onClick={() => { setZonas(zonas.slice(0, -1)); setAceite(false); }}>
                <Undo2 aria-hidden /> Desfazer última ocultação
              </button>
            </div>
          )}
          {!resultado && (
            <label>
              <input type="checkbox" checked={aceite} disabled={!!estado} onChange={(e) => setAceite(e.target.checked)} />
              Confirmei que os códigos estão tapados e as instruções legíveis.
            </label>
          )}
        </>
      )}
      {resultado && <Leitura resultado={resultado} />}
      {erro && <p role="alert">{erro}</p>}
      {estado && <p role="status">{estado === "preparar" ? "A preparar a fotografia…" : "A ler as regras e a conferir as zonas de jogo…"}</p>}
      <div className="foto-acoes">
        {foto && !resultado && <button className="primary" disabled={!aceite || !!estado || !!selecao} onClick={analisar}>Conferir prémio</button>}
        {!estado && <button className={foto ? "" : "primary"} onClick={() => ficheiro.current?.click()}>
          <Camera aria-hidden /> {foto ? "Outra fotografia" : "Escolher fotografia"}
        </button>}
        {(foto || estado) && <button onClick={limpar}><Trash2 aria-hidden /> Remover fotografia</button>}
        <button onClick={bloquear}>Bloquear</button>
      </div>
      {!foto && <p className="hint">JPEG, PNG ou WebP até 20 MB · A leitura é indicativa e pode falhar.</p>}
    </section>
  );
}
