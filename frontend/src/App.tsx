import { RaspadinhasTab } from "./tabs/RaspadinhasTab";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { useState } from "react";
import "./App.css";
import logo from "./assets/logo.png";
import { SupportFooter } from "./components/SupportFooter";
import { FutebolTab } from "./tabs/FutebolTab";
import { BilheteTab } from "./tabs/BilheteTab";
import { CodigoTab } from "./tabs/CodigoTab";
import { LotteryTab } from "./tabs/LotteryTab";
import { SportTab } from "./tabs/SportTab";
import { TotobolaTab } from "./tabs/TotobolaTab";

const SANTA_CASA_GAMES = [
  { id: "totobola", label: "Totobola" },
  { id: "totobola_extra", label: "Totobola Extra" },
  { id: "totoloto", label: "Totoloto" },
  { id: "euromilhoes", label: "Euromilhões" },
  { id: "eurodreams", label: "EuroDreams" },
  { id: "lotaria_classica", label: "Lotaria Clássica" },
  { id: "lotaria_popular", label: "Lotaria Popular" },
  { id: "m1lhao", label: "M1lhão" },
  { id: "chuva_milionarios", label: "Chuva de Milionários" },
  { id: "raspadinhas", label: "Raspadinhas" },
] as const;

const OTHER_SPORTS = [
  { id: "basquetebol", label: "Basquetebol" },
  { id: "nba", label: "NBA" },
  { id: "formula1", label: "Fórmula 1" },
  { id: "mma", label: "MMA" },
  { id: "raguebi", label: "Râguebi" },
  { id: "voleibol", label: "Voleibol" },
  { id: "andebol", label: "Andebol" },
] as const;

const ALL_SECTIONS = [
  { id: "santacasa", label: "Jogos Santa Casa" },
  { id: "futebol", label: "Futebol" },
  { id: "desportos", label: "Outros desportos" },
] as const;

// Futebol and Outros desportos hidden for now (user request, 2026-09-29): flip this back to
// ALL_SECTIONS to bring them back — the tabs' own code is untouched.
const SECTIONS = ALL_SECTIONS.filter((s) => s.id === "santacasa");

type Section = (typeof ALL_SECTIONS)[number]["id"];
type GameId = (typeof SANTA_CASA_GAMES)[number]["id"];
type SportId = (typeof OTHER_SPORTS)[number]["id"];

function App() {
  const [section, setSection] = useState<Section>("santacasa");
  // Each section remembers its last choice while the user visits the others.
  const [game, setGame] = useState<GameId>("totobola");
  const [sport, setSport] = useState<SportId>("basquetebol");
  const active = section === "santacasa" ? game : section;

  return (
    <div className="app" data-game={active}>
      <header>
        <h1 className="brand">
          <img src={logo} alt="desdobra1X2" width={360} height={87} />
        </h1>
        <p className="disclaimer">Ferramenta de análise e geração de apostas — não submete apostas automaticamente.</p>
      </header>

      <aside className="warning-banner" role="note" aria-label="Aviso importante">
        <strong>⚠ Aviso:</strong> as previsões do Totobola são meramente estatísticas e os números do Totoloto,
        Euromilhões e EuroDreams são gerados aleatoriamente. <strong>Não há qualquer garantia de acerto.</strong> Joga
        com responsabilidade — maiores de 18 anos.
      </aside>

      {SECTIONS.length > 1 && (
        <nav className="sections" aria-label="Secções">
          {SECTIONS.map((t) => (
            <button
              key={t.id}
              className={section === t.id ? "active" : ""}
              aria-pressed={section === t.id}
              onClick={() => setSection(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      )}

      {section === "santacasa" && (
        <nav className="tabs" aria-label="Jogos Santa Casa">
          {SANTA_CASA_GAMES.map((t) => (
            <button
              key={t.id}
              className={game === t.id ? "active" : ""}
              aria-pressed={game === t.id}
              onClick={() => setGame(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      )}

      {section === "desportos" && (
        <nav className="tabs" aria-label="Outros desportos">
          {OTHER_SPORTS.map((t) => (
            <button
              key={t.id}
              className={sport === t.id ? "active" : ""}
              aria-pressed={sport === t.id}
              onClick={() => setSport(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      )}

      <main>
        {active === "totobola" && <TotobolaTab game="totobola" title="Totobola" />}
        {active === "totobola_extra" && <TotobolaTab game="totobola_extra" title="Totobola Extra" />}
        {active === "futebol" && <FutebolTab />}
        {active === "desportos" && <SportTab name={OTHER_SPORTS.find((t) => t.id === sport)!.label} />}
        {active === "raspadinhas" && <RaspadinhasTab />}
        {active === "totoloto" && <LotteryTab game="totoloto" title="Totoloto" />}
        {active === "euromilhoes" && <LotteryTab game="euromilhoes" title="Euromilhões" />}
        {active === "eurodreams" && <LotteryTab game="eurodreams" title="EuroDreams" />}
        {active === "lotaria_classica" && <BilheteTab game="lotaria_classica" title="Lotaria Clássica" />}
        {active === "lotaria_popular" && <BilheteTab game="lotaria_popular" title="Lotaria Popular" />}
        {active === "m1lhao" && <CodigoTab game="m1lhao" title="M1lhão" />}
        {active === "chuva_milionarios" && <CodigoTab game="chuva_milionarios" title="Chuva de Milionários" />}
      </main>

      <SupportFooter />
      <Analytics />
      <SpeedInsights />
    </div>
  );
}

export default App;
