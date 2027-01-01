import { SuggestionForm } from "./SuggestionForm";

const apoios = [
  ["Buy Me a Coffee", import.meta.env.VITE_BUYMEACOFFEE_URL],
  ["Ko-fi", import.meta.env.VITE_KOFI_URL],
  ["PayPal", import.meta.env.VITE_PAYPAL_URL],
];

export function SupportFooter() {
  return (
    <footer className="site-footer">
      <div className="hint">
        Ferramenta gratuita e independente. Joga com responsabilidade — maiores de 18 anos. ·{" "}
        <a href="/conferir-sorteios.html">Guia para conferir sorteios</a> ·{" "}
        <a href="/termos.html">Termos</a> · <a href="/privacidade.html">Privacidade</a> · <SuggestionForm />
      </div>
      {apoios.some(([, url]) => url?.trim().startsWith("https://")) && (
        <div className="apoios">
          <strong>Apoiar o projeto</strong>
          {apoios.map(([nome, url]) =>
            url?.trim().startsWith("https://") ? (
              <a key={nome} className="support-button" href={url.trim()} target="_blank" rel="noopener noreferrer">
                {nome}
              </a>
            ) : null,
          )}
        </div>
      )}
    </footer>
  );
}
