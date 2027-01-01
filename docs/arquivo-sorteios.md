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

A tarefa `.github/workflows/sync-sorteios.yml` usa o segredo `DATABASE_URL` do repositório. Executa a sincronização completa, incluindo calendários e jogos, às 7h30, 19h30 e 23h00 em `Europe/Lisbon`. Entre as 19h30 e as 23h00, recolhe resultados e prémios dos nove jogos de 15 em 15 minutos com `python -m app.sync_draws --resultados` nas execuções intermédias. Às terças e quintas há também uma recolha de resultados às 13h, após as extrações das lotarias. O GitHub Actions pode atrasar execuções.

Antes de instalar dependências, o servidor Ubuntu do GitHub tenta abrir a página de resultados da Santa Casa. Se falhar, tenta a página do Totoloto. O `curl` segue redirecionamentos, deteta erros HTTP e repete cada pedido uma vez após 10 segundos em caso de falha transitória, como um tempo de espera excedido.

Se as duas páginas falharem ou o comando de sincronização terminar com erro, a tarefa `resultados-alternativa` repete a verificação e a recolha no mesmo modo num servidor Ubuntu ARM64. Nesse caso, consulta o resultado desta segunda tarefa para confirmar a atualização. Uma nova falha fica assinalada como erro. A tarefa de raspadinhas é independente.

Se os servidores do GitHub tiverem dificuldades persistentes em chegar à Santa Casa, a variável de repositório `SORTEIOS_RUNNER_ALTERNATIVO` permite indicar a etiqueta de um servidor de confiança já configurado no GitHub Actions, com acesso à fonte e à base de dados. Por omissão, a etiqueta é `ubuntu-24.04-arm`.

Durante a recolha, uma falha temporária de ligação dá origem a uma segunda tentativa. A tarefa assinala calendários vazios, jogos em falta e resultados atuais sem prémios e continua a atualizar os outros jogos. O arquivo recusa substituir um resultado por outro com menos prémios, resultados de partidas, códigos ou sequências. Se a fonte corrigir oficialmente uma lista para menos entradas, verifica o concurso antes de corrigir o arquivo.

Verifica o histórico no separador Actions do GitHub. Para repetir a sincronização completa, abre «Recolher resultados e prémios» e escolhe «Run workflow» em `master`. Para recuperar concursos mais antigos, executa `python -m app.sync_draws --historico` com a ligação definida. Este modo percorre os seletores da Santa Casa e atualiza os concursos disponíveis, incluindo os prémios. Uma interrupção prolongada pode deixar lacunas.

## Consulta

Usa `GET /api/sorteios/totobola_extra?limite=10` ou substitui o jogo pelo identificador usado na aplicação. O limite predefinido é 30 e o máximo é 100. Cada registo inclui `estado`, `calendario`, `jogos` e `resultado`, com os prémios em `resultado.premios`. Os dados ainda desconhecidos aparecem como `null`.

A aplicação consulta primeiro a base de dados e mostra os concursos ainda em prazo e os dois resultados mais recentes disponíveis. O campo `arquivado` identifica a origem na API. Se faltarem dados, a aplicação tenta obter os dados da Santa Casa. Para conferir prémios com dados guardados é obrigatório indicar o concurso completo. Sem calendário válido, a aplicação permite repetir o pedido ou introduzir os jogos à mão.

## Verificação da atualidade por jogo

Os horários em `app/services/draw_schedule.py` indicam quando começar a verificar resultados, em hora de Lisboa. A publicação pode ocorrer mais tarde.

| Jogo | Verificação |
|---|---|
| Euromilhões | Terça e sexta às 20h |
| M1lhão | Última sexta-feira do mês às 20h |
| Totoloto | Quarta e sábado às 20h30 |
| EuroDreams | Segunda e quinta às 20h |
| Lotaria Clássica | Terça às 12h30 |
| Lotaria Popular | Quinta às 12h30 |
| Totobola | Domingo às 22h30 |
| Totobola Extra | Data do concurso às 22h30. Sem calendário, procurar novidades na terça, quarta, quinta e domingo à noite. |
| Chuva de Milionários | Sorteios especiais. Verificar novidades nas janelas do Euromilhões. |

A API verifica a última data prevista em qualquer dia da semana. Na quinta-feira, por exemplo, se o último Euromilhões guardado for o de sexta, falta o de terça. A API também procura uma lacuna entre os dois resultados mais recentes e verifica os dois últimos concursos anunciados no calendário. Um concurso publicado pode antecipar a verificação.

Se o arquivo tiver um resultado em atraso, cada pedido do último concurso consulta diretamente a Santa Casa, mesmo após um erro ou uma resposta antiga na mesma janela. Se a lacuna persistir, a resposta inclui a data em falta em `data_prevista`. A conferência exige então o identificador do concurso. O workflow verifica as mesmas datas antes de assinalar sucesso.

Com a página visível, a interface volta a verificar o resultado a cada minuto em caso de erro, data pendente ou falta de prémios. Nos restantes casos verifica de 15 em 15 minutos e ao regressar à página. Se a fonte estiver inacessível a partir do servidor, o aviso permite abrir diretamente a página oficial do jogo.

Nos jogos extraordinários, a janela serve para consultar a fonte. Só uma data oficial guardada permite indicar um resultado em falta. A hora de verificação do Totobola é uma estimativa operacional, pois depende do fim dos jogos. [Horários da Santa Casa](https://www.jogossantacasa.pt/web/SCMediador/verDetalhe?contentId=54) · [Totoloto](https://www.jogossantacasa.pt/web/SCInstitucional/verDetalhe?contentId=36) · [Totobola](https://www.jogossantacasa.pt/web/SCInstitucional/verDetalhe?contentId=39) · [M1lhão](https://www.jogossantacasa.pt/html/QRCodeJSC/landings/LP-milhao.html)

As consultas passam pela API na Vercel. Se a ligação da Vercel à Santa Casa também falhar, o último resultado guardado pode ficar desatualizado. As visitas recuperam o concurso mais recente e o anterior quando disponíveis. Para recuperar lacunas mais antigas usa `--historico`.
