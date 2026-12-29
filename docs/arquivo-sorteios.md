# Arquivo de sorteios

O backend guarda cada concurso por jogo, número e ano. A apresentação mantém o identificador completo da fonte. O arquivo distingue concursos em jogo, concursos fechados à espera do resultado e concursos concluídos. O fecho usa a hora de Lisboa. Um resultado publicado prevalece sobre um calendário anterior.

A aplicação guarda os calendários do Totobola, Totobola Extra, Totoloto, Euromilhões e EuroDreams e os jogos dos dois Totobolas quando os obtém. Guarda ainda o último resultado e o anterior, com os prémios publicados, destes cinco jogos e das Lotarias Clássica e Popular, M1lhão e Chuva de Milionários. Estes quatro últimos só têm fonte de resultados na aplicação. As notícias de raspadinhas mantêm a seleção editorial.

## Configuração

Sem `DATABASE_URL`, o ficheiro local é `backend/data/sorteios.sqlite3`. Podes mudar a pasta com `DATA_DIR`. Na Vercel o disco temporário não assegura persistência. Configura `DATABASE_URL` no ambiente do backend e do processo de sincronização com a ligação PostgreSQL do fornecedor, incluindo os parâmetros TLS. A conta precisa de permissão para criar a tabela `sorteios`, ler, inserir e atualizar. Nunca coloques a ligação numa variável `VITE_*`.

A base é criada na primeira utilização local. Em PostgreSQL a base deve existir e a aplicação cria a tabela. Mudar de ligação deixa o arquivo anterior no suporte original.

## Atualização

As consultas à fonte através da API alimentam o arquivo. Para atualizar todos os jogos independentemente das visitas, executa a partir da raiz com as variáveis definidas no ambiente do processo.

```powershell
Set-Location backend
.\venv\Scripts\python.exe -m pip install -r requirements.txt
.\venv\Scripts\python.exe -B -m app.sync_draws
```

O comando pode ser repetido. Para usar a ligação de `backend/.env` em PowerShell, na pasta `backend`, executa `.\venv\Scripts\python.exe -B -c "from dotenv import load_dotenv; import runpy; load_dotenv('.env', override=True); runpy.run_module('app.sync_draws', run_name='__main__')"`.

A tarefa `.github/workflows/sync-sorteios.yml` usa o segredo `DATABASE_URL` do repositório e executa `python -m app.sync_draws --resultados`. Recolhe apenas resultados e prémios dos nove jogos, todos os dias de 15 em 15 minutos das 19h30 às 23h00, inclusive, no fuso `Europe/Lisbon`. São 15 horários diários com mudança automática da hora. O GitHub Actions pode atrasar execuções. Os calendários continuam a ser atualizados pela aplicação e pela sincronização completa.

Verifica o histórico no separador Actions do GitHub. Para recuperar concursos mais antigos, executa `python -m app.sync_draws --historico` com a ligação definida. Este modo percorre os seletores da Santa Casa e atualiza os concursos disponíveis, incluindo os prémios. Uma interrupção prolongada pode deixar lacunas.

## Consulta

Usa `GET /api/sorteios/totobola_extra?limite=10` ou substitui o jogo pelo identificador usado na aplicação. O limite predefinido é 30 e o máximo é 100. Cada registo inclui `estado`, `calendario`, `jogos` e `resultado`, com os prémios em `resultado.premios`. Os dados ainda desconhecidos aparecem como `null`.

Se a Santa Casa falhar, a aplicação pode apresentar o calendário guardado ainda em prazo e os dois resultados mais recentes disponíveis na base. A interface identifica a cópia e mostra a data. Para conferir prémios com dados guardados é obrigatório indicar o concurso completo. Sem calendário válido, a aplicação permite repetir o pedido ou introduzir os jogos à mão.
