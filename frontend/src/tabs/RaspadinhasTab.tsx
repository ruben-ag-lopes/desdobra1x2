import { GameHeading } from "../components/GameHeading";
import { ConferirRaspadinha } from "../components/ConferirRaspadinha";
import { useEffect, useState } from "react";
import { noticiasRecentes } from "./raspadinhas";
import { catalogo as inicial, porPreco, type CatalogoRaspadinhas } from "./catalogoRaspadinhas";
import { getCatalogoRaspadinhas } from "../api/client";

const moeda = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR", minimumFractionDigits: 0 });
const data = new Intl.DateTimeFormat("pt-PT", { dateStyle: "long", timeZone: "Europe/Lisbon" });

export function RaspadinhasTab() {
  const [agora, setAgora] = useState(() => new Date());
  const [catalogo, setCatalogo] = useState<CatalogoRaspadinhas>(inicial);
  useEffect(() => {
    let active = true;
    getCatalogoRaspadinhas()
      .then((atual) => {
        if (active && atual?.jogos.length && atual.consulta >= inicial.consulta) setCatalogo(atual);
      })
      .catch(() => {
        // Manter a lista datada incluída na aplicação.
      });
    const timer = window.setInterval(() => setAgora(new Date()), 60000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);
  const artigos = noticiasRecentes(agora);
  return (
    <div className="tab-content">
      <GameHeading title="Raspadinhas" />
      <ConferirRaspadinha />
      <details className="raspadinhas-catalogo">
        <summary>Raspadinhas disponíveis nos pontos de venda ({catalogo.jogos.length})</summary>
        <p className="hint">
          Lista consultada em {data.format(new Date(catalogo.consulta))}.{" "}
          <a href={catalogo.fonte} target="_blank" rel="noopener noreferrer">
            Ver catálogo dos Jogos Santa Casa ↗
          </a>
        </p>
        <ul>
          {porPreco(catalogo.jogos).map((jogo) => (
            <li key={jogo.numero}>
              <span>{jogo.nome} <small className="hint">Jogo {jogo.numero}</small></span>
              <strong>{jogo.preco == null ? "Por confirmar" : moeda.format(jogo.preco)}</strong>
            </li>
          ))}
        </ul>
      </details>
      <h3>Grandes prémios</h3>
      <p>Seleção de notícias sobre prémios de 10 000 € ou mais que saíram há menos de 60 dias.</p>
      <p className="hint">A lista é parcial. Os prémios anteriores não indicam onde vai sair o próximo.</p>
      {artigos.length === 0 && <p>Não há notícias selecionadas para este período.</p>}
      {artigos.map((n) => (
        <article className="ultimo-sorteio noticia" key={n.url}>
          <time dateTime={n.premio}>Prémio de {data.format(new Date(n.premio))}</time>
          <h3>
            {moeda.format(n.euros)} · {n.local}
          </h3>
          <p>
            Raspadinha premiada · <strong>{n.raspadinha ?? "Nome não indicado na notícia"}</strong> ·{" "}
            {moeda.format(n.preco)}
          </p>
          <p>{n.resumo}</p>
          <a href={n.url} target="_blank" rel="noopener noreferrer">
            Ler notícia · {n.fonte} ↗
          </a>
          {" · "}Publicado em <time dateTime={n.publicacao}>{data.format(new Date(n.publicacao))}</time>
        </article>
      ))}
    </div>
  );
}
