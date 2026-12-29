CREATE TABLE IF NOT EXISTS public.catalogo_raspadinhas (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    consulta TEXT NOT NULL,
    jogos TEXT NOT NULL
);
GRANT SELECT, INSERT, UPDATE ON public.catalogo_raspadinhas TO desdobra_sorteios;
