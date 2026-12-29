import { useEffect, useState } from "react";
import { noticiasRecentes } from "./raspadinhas";

const moeda = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const data = new Intl.DateTimeFormat("pt-PT", { dateStyle: "long", timeZone: "Europe/Lisbon" });

export function RaspadinhasTab() {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setAgora(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const artigos = noticiasRecentes(agora);
  return (
    <div className="tab-content">
      <h2>Raspadinhas · Grandes prémios</h2>
      <p>Seleção de notícias sobre prémios de 10 000 € ou mais que saíram há menos de 60 dias.</p>
      <p className="hint">A lista é parcial. Os prémios anteriores não indicam onde vai sair o próximo.</p>
      {artigos.length === 0 && <p>Não há notícias selecionadas para este período.</p>}
      {artigos.map((n) => (
        <article className="ultimo-sorteio noticia" key={n.url}>
          <time dateTime={n.premio}>Prémio de {data.format(new Date(n.premio))}</time>
          <h3>{moeda.format(n.euros)} · {n.local}</h3>
          <p>Raspadinha premiada · <strong>{n.raspadinha ?? "Nome não indicado na notícia"}</strong> · {moeda.format(n.preco)}</p>
          <p>{n.resumo}</p>
          <a href={n.url} target="_blank" rel="noopener noreferrer">Ler notícia · {n.fonte} ↗</a>
          {" · "}Publicado em <time dateTime={n.publicacao}>{data.format(new Date(n.publicacao))}</time>
        </article>
      ))}
    </div>
  );
}
