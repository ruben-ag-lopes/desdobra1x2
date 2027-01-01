import {
  CloudRain,
  Clover,
  Coins,
  Dices,
  Football,
  Goal,
  Moon,
  MoonStar,
  ShieldAlert,
  Star,
  Sun,
  Ticket,
  Tickets,
} from "lucide-react";
import { RaspadinhasTab } from "./tabs/RaspadinhasTab";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { useState } from "react";
import "./App.css";
import logo from "./assets/logo.webp";
import { SupportFooter } from "./components/SupportFooter";
import { Patrocinio } from "./components/Patrocinio";
import { FutebolTab } from "./tabs/FutebolTab";
import { BilheteTab } from "./tabs/BilheteTab";
import { CodigoTab } from "./tabs/CodigoTab";
import { LotteryTab } from "./tabs/LotteryTab";
import { SportTab } from "./tabs/SportTab";
import { TotobolaTab } from "./tabs/TotobolaTab";

const SANTA_CASA_GAMES = [
  { id: "totobola", label: "Totobola", icon: Football },
  { id: "totobola_extra", label: "Totobola Extra", icon: Goal },
  { id: "totoloto", label: "Totoloto", icon: Dices },
  { id: "euromilhoes", label: "Euromilhões", icon: Star },
  { id: "eurodreams", label: "EuroDreams", icon: MoonStar },
  { id: "lotaria_classica", label: "Lotaria Clássica", icon: Ticket },
  { id: "lotaria_popular", label: "Lotaria Popular", icon: Tickets },
  { id: "m1lhao", label: "M1lhão", icon: Coins },
  { id: "chuva_milionarios", label: "Chuva de Milionários", icon: CloudRain },
  { id: "raspadinhas", label: "Raspadinhas", icon: Clover },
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

function toggleTheme() {
  const root = document.documentElement;
  const next = getComputedStyle(root).colorScheme === "dark" ? "light" : "dark";
  root.dataset.theme = next;
  try {
    localStorage.setItem("desdobra1x2.tema", next);
  } catch {
    // O tema escolhido continua ativo nesta página.
  }
}

function App() {
  const [section, setSection] = useState<Section>("santacasa");
  // Each section remembers its last choice while the user visits the others.
  const [game, setGame] = useState<GameId>("totobola");
  const [sport, setSport] = useState<SportId>("basquetebol");
  const active = section === "santacasa" ? game : section;

  return (
    <div className="app" data-game={active}>
      <a className="skip-link" href="#jogo">
        Saltar para o jogo
      </a>
      <header className="masthead">
        <h1 className="brand">
          <img src={logo} alt="desdobra1X2" width={720} height={174} fetchPriority="high" />
        </h1>
        <button className="theme" onClick={toggleTheme}>
          <span className="to-dark">
            <Moon aria-hidden />
            <span className="sr-only">Ativar tema escuro</span>
          </span>
          <span className="to-light">
            <Sun aria-hidden />
            <span className="sr-only">Ativar tema claro</span>
          </span>
        </button>
        <p className="disclaimer">Analisa, gera e confere apostas. A submissão fica a teu cargo.</p>
      </header>

      <aside className="warning-banner" role="note" aria-label="Jogo responsável">
        <ShieldAlert aria-hidden />
        <p>
          As previsões do Totobola são estatísticas. Os números do Totoloto, Euromilhões e EuroDreams são aleatórios.{" "}
          <strong>Não há garantia de acerto.</strong> Joga com responsabilidade. Só para maiores de 18 anos.
        </p>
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
              aria-current={game === t.id ? "true" : undefined}
              data-game={t.id}
              onClick={() => setGame(t.id)}
            >
              <t.icon aria-hidden />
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

      <main id="jogo" key={active} tabIndex={-1}>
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

      {active !== "raspadinhas" && <Patrocinio />}
      <SupportFooter />
      <Analytics />
      <SpeedInsights />
    </div>
  );
}

export default App;
