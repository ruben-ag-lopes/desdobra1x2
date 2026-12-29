# Desenvolvimentos do desdobra1X2

Atualizado em 29 de dezembro de 2026. A aplicação apresenta os Jogos Santa Casa. O utilizador decide e submete as apostas. As previsões são estatísticas, os sorteios são aleatórios e não há garantia de acerto. Joga com responsabilidade.

## Funcionalidades e manutenção

| Área | Funcionamento | Ficheiros principais |
|---|---|---|
| Totobola e Extra | Jogos oficiais e manuais, Super 14, fixos, duplas, probabilidades e desdobramento. Duas apostas por omissão, de 1 a 500, até 20 jogos. Alterações aos jogos ou à quantidade invalidam resultados e resumos anteriores. | `frontend/src/tabs/TotobolaTab.tsx`, `backend/app/services/totobola_engine.py` |
| Critérios | O botão **Editar critérios** abre os controlos antes do cálculo. O motor determina 1/X/2. | `CriteriaDialog.tsx`, `shares.ts`, `criteriaProfile.ts`, `trained_model.py` |
| Totoloto, Euromilhões e EuroDreams | Gerar, copiar e conferir chaves. Frequências limitadas aos concursos recentes da fonte, com período observado. | `LotteryTab.tsx`, `santacasa_results.py` |
| Lotarias Clássica e Popular | Sugestões e conferência de bilhetes e terminações. | `BilheteTab.tsx`, `bilhete.py` |
| M1lhão e Chuva de Milionários | Conferência de códigos e prémios. | `CodigoTab.tsx`, `codigo.py` |
| Raspadinhas | Seleção manual de notícias de prémios de pelo menos 10 000 € com menos de 60 dias, em hora de Lisboa. | `frontend/src/tabs/raspadinhas.ts` |
| Apoio e sugestões | Buy Me a Coffee, Ko-fi e PayPal quando configurados. Sugestões em `DATA_DIR/sugestoes.jsonl`, temporárias na Vercel. | `SupportFooter.tsx`, `feedback.py` |

Para acrescentar uma notícia, confirma na fonte a data do prémio, a publicação, o local, o valor, o preço, o nome e o endereço. Usa `null` se a notícia omitir o nome. A Boas Festas de Braga custou 5 €. Na Lousã só foi confirmado o preço de 3 €. Testa e publica a interface.

Às 19h30 de Lisboa, a tarefa `raspadinhas` do GitHub Actions consulta [o catálogo oficial](https://www.jogossantacasa.pt/web/JogarLotInst/) e atualiza a tabela `catalogo_raspadinhas` na Neon. O site lê `/api/raspadinhas/catalogo` e tem uma lista inicial em `frontend/src/tabs/catalogoRaspadinhas.ts`. Uma falha na recolha preserva a última lista válida.

Para instalar o catálogo numa nova base Neon, executa `backend/app/storage/catalogo_raspadinhas.sql` no SQL Editor com a conta proprietária. O ficheiro cria a tabela e concede ao utilizador da aplicação acesso de leitura e atualização.

O resumo da execução apresenta os artigos encontrados no Google Notícias nos últimos 60 dias. Confirma os dados e elimina duplicados antes de editar `frontend/src/tabs/raspadinhas.ts`. Para repetir a pesquisa e atualizar o catálogo, executa na pasta `backend` com a ligação definida em `.env`.

```powershell
.\venv\Scripts\python.exe -m dotenv -f .env run --override -- .\venv\Scripts\python.exe -B -m app.raspadinhas
```

## Personalizar os critérios

1. Abre o Totobola ou o Totobola Extra e escolhe **Editar critérios**.
2. Antes de calcular, ajusta a influência de Elo, fator casa, ataque, defesa e confronto direto. Cada controlo vai de 0% a 100% da influência original. A alteração aplica-se aos modelos treinados. Elo direto e estimativas sem histórico têm regras próprias.
3. Aplica os critérios. Com jogos presentes, a aplicação calcula as probabilidades. Depois de um cálculo com modelos treinados, a janela mostra as parcelas dos critérios, que somam 100%. **Aplicar e recalcular** mantém o tipo de cálculo anterior. **Repor predefinidos** restaura o modelo.
4. Usa **Calcular** para gerar as apostas. O perfil fica no navegador em `desdobra1x2.criterios`. O resumo opcional usa `ANTHROPIC_API_KEY` no backend e explica os valores calculados.

## Arranque local no Windows

Abre dois terminais PowerShell. Usa Python 3.12 e Node 24. Cria o ambiente com `python -m venv venv` dentro de `backend` se necessário. A instalação de pacotes é necessária na primeira utilização e quando mudam as dependências.

```powershell
Set-Location C:\Users\HP\Desktop\web_projects\desdobra1x2\backend
.\venv\Scripts\python.exe -m pip install -r requirements.txt
.\venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000 --env-file .env
```

```powershell
Set-Location C:\Users\HP\Desktop\web_projects\desdobra1x2\frontend
npm.cmd ci
npm.cmd run dev
```

Abre http://localhost:5173 e consulta http://localhost:8000/docs. A opção `--env-file .env` carrega a ligação à Neon. Para trabalhar isoladamente, omite essa opção e garante que o processo não tem `DATABASE_URL`. Nesse caso o arquivo usa `backend/data/sorteios.sqlite3`.

## Neon e sincronização

O projeto Neon `desdobra1x2` está em Frankfurt, no ramo `production`, base `neondb`. A tabela `sorteios` usa jogo e número normalizado com ano. O campo `resultado` contém os prémios. O utilizador `desdobra_sorteios` tem acesso de leitura, inserção e atualização. A ligação com pooling está em `backend/.env`, no segredo GitHub Actions `DATABASE_URL` e na variável de produção da Vercel com o mesmo nome. Mantém estas ligações privadas. Para mudar a ligação atualiza os três locais e volta a publicar na Vercel.

O GitHub Actions recolhe os dois resultados mais recentes de cada jogo de 15 em 15 minutos, das 19h30 às 23h00 inclusive, em `Europe/Lisbon`. A primeira execução inclui os calendários e jogos. As restantes usam `--resultados`. A interface lê primeiro a base de dados. Os 15 horários podem sofrer atrasos. Consulta [as execuções](https://github.com/ruben-ag-lopes/desdobra1x2/actions/workflows/sync-sorteios.yml) ou usa na raiz do projeto

```powershell
gh run list --workflow sync-sorteios.yml -L 10
gh run view ID_DA_EXECUCAO --log-failed
```

Para uma atualização manual, escolhe **um** dos comandos seguintes na pasta `backend`. Todos usam a ligação de `.env` e escrevem na base configurada. O primeiro inclui calendários e jogos. O segundo recolhe só resultados e prémios. O terceiro percorre todos os concursos disponíveis nos seletores oficiais, podendo demorar vários minutos. Os concursos fora desses seletores dependem do histórico já guardado.

```powershell
.\venv\Scripts\python.exe -m dotenv -f .env run --override -- .\venv\Scripts\python.exe -B -m app.sync_draws
.\venv\Scripts\python.exe -m dotenv -f .env run --override -- .\venv\Scripts\python.exe -B -m app.sync_draws --resultados
.\venv\Scripts\python.exe -m dotenv -f .env run --override -- .\venv\Scripts\python.exe -B -m app.sync_draws --historico
```

Se faltar a CLI dotenv, instala `python-dotenv[cli]` com o pip do ambiente virtual. Repete a operação se houver falhas. A chave da tabela evita duplicações. Para ver a cobertura, abre o SQL Editor da Neon e executa

```sql
SELECT jogo, count(resultado) AS concluidos, max(data) FILTER (WHERE resultado IS NOT NULL) AS ultimo,
       count(*) FILTER (WHERE resultado IS NULL AND fecho::timestamp > now() AT TIME ZONE 'Europe/Lisbon') AS em_jogo
FROM sorteios GROUP BY jogo ORDER BY jogo;
```

## Diagnóstico de um 502

1. Copia a referência do erro. Na raiz, consulta os registos recentes da Vercel com `npx.cmd --yes vercel logs --environment production --query REFERENCIA`.
2. Verifica a API, o calendário e o arquivo. Substitui o jogo no último endereço para consultar outros históricos.

```powershell
Invoke-RestMethod https://www.desdobra1x2.pt/api/health
Invoke-RestMethod https://www.desdobra1x2.pt/api/totobola/draws
Invoke-RestMethod https://www.desdobra1x2.pt/api/totobola/totobola_extra/ultimo-concurso
Invoke-RestMethod 'https://www.desdobra1x2.pt/api/sorteios/totobola_extra?limite=100'
```

3. Se a Santa Casa exceder o tempo de espera, o calendário pode usar concursos guardados ainda em prazo. Os últimos resultados podem ser recuperados do arquivo. O campo `arquivado` indica uma cópia. Confirma a data e o concurso antes de conferir. Se faltarem dados, verifica a ligação e executa a sincronização completa. Para um calendário sem jogos, usa **Tentar novamente** ou adiciona os jogos manualmente.

## Testar e publicar

Na raiz, executa estes passos e confirma o resultado de cada comando antes de avançar.

```powershell
Set-Location backend
.\venv\Scripts\python.exe -B -m unittest discover -s tests
Set-Location ..\frontend
npm.cmd test
npm.cmd run lint
npm.cmd run build
Set-Location ..
git status --short --branch
git config user.email
gh api user --jq .login
```

Confirma o ramo `master`, a conta `ruben-ag-lopes` e o email privado do GitHub associado. Seleciona apenas os ficheiros alterados da tarefa com `git add -- caminho/do/ficheiro`. Exclui credenciais, dados, dependências e capturas. Mantém a ligação `.vercel/` existente.

```powershell
git diff --cached --stat
git diff --cached --check
git commit -m "Describe the changes"
git push origin master
npx.cmd --yes vercel --prod --yes
```

O push atualiza o GitHub. A CLI publica a aplicação na Vercel. Confirma a conclusão da publicação, testa o domínio e os pedidos acima e abre os dois Totobolas para verificar o botão de critérios. Consulta também [o arquivo](docs/arquivo-sorteios.md) e o guia local `docs/deploy-vercel.md`.
