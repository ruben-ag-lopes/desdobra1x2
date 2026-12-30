# Cobertura das competições

Já estão cobertas 22 ligas (Primeira Liga, as cinco grandes, as segundas divisões europeias, Escócia, Holanda, Bélgica, Turquia e Grécia) e as seleções, com modelo e backtest por liga ([backtests/README.md](backtests/README.md)). No Totobola, a competição indicada pela Santa Casa decide o modelo.

## Histórico adicional do Totobola

O motor carrega 58 modelos pré-treinados em `backend/app/research/europe_models.json`. A competição indicada pela Santa Casa tem prioridade. Para usar o modelo, ambas as equipas precisam de pelo menos cinco jogos. A identificação usa nomes normalizados e sinónimos explícitos, com equipas B e escalões jovens distintos. O histórico é fixo até ao próximo treino.

| Grupo | Jogos | Últimos dados | Jogos de teste | Log loss das frequências | Log loss do modelo |
|---|---:|---|---:|---:|---:|
| Liga 2, Liga 3 e Campeonato de Portugal | 4 413 | 30/05/2026 | 1 581 | 1,079 | 1,046 |
| Liga dos Campeões, Liga Europa, Conference League e Supertaça Europeia | 2 570 | 31/05/2025 | 745 | 1,027 | 0,998 |
| Taça de Portugal e Taça da Liga | 555 | 25/05/2025 | 67 | 1,037 | 0,970 |
| Liga dos Campeões feminina | 423 | 24/05/2025 | 77 | 0,933 | 0,674 |
| UEFA Youth League | 554 | 28/04/2025 | 95 | 1,064 | 0,988 |

O modelo português partilha o Elo das três divisões, incluindo as quatro séries e a fase de subida do Campeonato de Portugal. Os dados da Liga 3 e do Campeonato de Portugal terminam em 2024/25. A Liga 2 inclui 2025/26. A LaLiga 2 usa o modelo SP2 da football-data.co.uk com oito épocas e o mercado de mais de 2,5 golos já validado.

Os restantes 53 modelos cobrem ligas nacionais europeias, incluindo divisões inferiores e quatro ligas femininas. A lista completa, períodos, número de jogos e métricas estão no ficheiro de modelos. As ligas de calendário anual têm cobertura variável. Os novos modelos fornecem previsões 1X2.

### Validação

O treino usa resultados anteriores ao período de teste. A validação usa os últimos 365 dias, exceto em Portugal, onde começa em julho de 2024 para incluir as três divisões. A escolha privilegia o Elo quando fica a menos de 0,002 do modelo de Poisson e melhora o log loss das frequências. A tabela avalia os modelos de referência antes de aplicar os pesos do boletim.

Com treino até junho de 2024, o Elo partilhado obteve 1,078 na Liga 2, 1,070 na Liga 3 e 0,999 no Campeonato de Portugal. No teste isolado da Liga 2 de 2025/26, com treino até junho de 2025, o Elo obteve 1,096 face a 1,078 das frequências. O benefício é variável por época.

### Atualização

Em `backend/`, executa `.\venv\Scripts\python.exe -B -m app.research.europe_models` para treinar a partir da cache em `data/extra`. A opção `--download` atualiza os CSV e recolhe as épocas da API-Football em falta com `API_FOOTBALL_KEY` no ambiente. O plano gratuito consultado cobre 2022/23 a 2024/25. A aplicação usa os parâmetros, classificações e resumos por equipa produzidos pelo treino.

Fontes de resultados e atribuição ao autor do arquivo complementar, D. Devetak, sob CC BY 4.0. O treino seleciona as competições e transforma os resultados em parâmetros e estatísticas. [API-Football](https://www.api-football.com/) · [Football-Data](https://www.football-data.co.uk/data.php) · [Football Results Dataset](https://github.com/ddevetak/football-results-dataset) · [Licença](https://creativecommons.org/licenses/by/4.0/)

## Expansão prevista

| Divisão | Equipas | Fonte de dados proposta |
|---|---|---|
| Liga Portugal 2 | 18 | API-Football |
| Liga 3 | 24 (2 séries + fases finais) | API-Football; confirmar com o portal da FPF |
| Campeonato de Portugal | 56 (4 séries) | API-Football; confirmar com o portal da FPF |
| Taça de Portugal, Taça da Liga | todas as divisões | API-Football |

- **API-Football:** o plano gratuito tem 100 pedidos/dia. A atualização das épocas mais recentes depende da cobertura disponível.
- **Portal de resultados da FPF:** fonte oficial para validar. Só usar se os termos permitirem a recolha automática.
- **zerozero.pt e Transfermarkt:** não usar (os termos proíbem, em regra, a recolha automática).

### Como modelar
1. **Um Elo português único, das 4 divisões:** as subidas e descidas levam o rating da equipa consigo, e os jogos da Taça de Portugal entre divisões diferentes calibram a diferença de nível.
2. **Equipas novas** (vindas dos distritais) entram com o rating médio das equipas que desceram para essa divisão.
3. **Vantagem de casa e taxa de empates por divisão**, porque o empate é mais frequente nas divisões baixas.
4. **Sem odds:** não há comparação com casas de apostas. Validar contra as frequências históricas e o método anterior.
5. **Equipas B e sub-23** são equipas diferentes da principal.
6. **Sinónimos** dos nomes usados pela Santa Casa ("Vitória SC", "Belenenses", …), numa tabela editável (`team_aliases`, plano 4).

## Outras ligas
| Grupo | Ligas | Fonte | Nota |
|---|---|---|---|
| Europa, 2.ª fase | Suécia, Noruega, Dinamarca, Áustria, Suíça, Polónia | football-data.co.uk, ficheiros "new" | Existem, com odds de fecho. Formato diferente das ligas atuais e épocas por ano civil. |
| Fora da Europa | Brasil, Argentina, EUA (MLS), México, Japão | football-data.co.uk, ficheiros "new" | Mesmo formato e a mesma nota. |
| Competições europeias e taças | Liga dos Campeões, Liga Europa, Conference League | API-Football ou football-data.org | Ver o plano 6. |

## Página de análise de cada jogo
Já mostramos 1X2, golos e resultados prováveis. Faltam:
- forma: últimos 5 resultados de cada equipa (V/E/D) e golos marcados e sofridos;
- Elo das duas equipas e a sua evolução na época;
- confrontos diretos (últimos 5);
- classificação atual (API-Football);
- API `GET /api/futebol/jogos/{id}`.

## Fases
| Fase | Entrega |
|---|---|
| 1 | Liga 2, Liga 3, Campeonato de Portugal: sincronização, Elo português, backtest por divisão, sinónimos |
| 2 | Europa 2.ª fase e fora da Europa |
| 3 | Página de análise de cada jogo |
| 4 | Competições europeias e taças (Elo entre ligas) |
| 5 | Tudo na base de dados (plano 4) + tarefa diária |

## Medida de sucesso
- **Cobertura do Totobola:** % de jogos dos concursos que usam modelo treinado, medida nos últimos concursos. Objetivo ≥ 95%.
- **Por liga:** log loss do modelo escolhido menor do que o das frequências históricas e menor ou igual ao do método anterior.

## Riscos
- O plano gratuito da API-Football pode limitar as épocas antigas. Se não chegar, há planos pagos (preço a confirmar).
- Confirmar os termos de uso das fontes para um site público com donativos ou anúncios.
- Menos jogos por equipa e mais mudanças de plantel: previsões menos precisas. O pop-up deve dizê-lo ("Campeonato de Portugal: histórico curto").
