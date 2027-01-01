# desdobra1X2 · Guia de publicação e plano móvel

Revisão de 1 de janeiro de 2027 · Portugal · Documento interno

## 01 · Como aparecer nos recomendados da Google?

A prioridade é tornar o conteúdo útil e fácil de encontrar. A Pesquisa responde a consultas. O Discover recomenda páginas em função dos interesses de cada pessoa. Uma página indexada e conforme às políticas pode ser escolhida automaticamente. Não há inscrição especial nem garantia de destaque. A compra de anúncios não garante recomendações.

### O que já está preparado no projeto

- A página inicial identifica o desdobra1X2, descreve a ferramenta e indica o endereço canónico https://www.desdobra1x2.pt/. A raiz sem www já redireciona com HTTP 308 para esse endereço.
- O guia /conferir-sorteios.html explica uma dúvida concreta com os concursos 104 e 105 do EuroDreams. Tem texto HTML legível sem JavaScript, identificação editorial, data, ligação à fonte e ilustração original de 1280 × 720. A imagem está indicada em og:image e a pré-visualização grande está autorizada.
- O rodapé liga ao guia. O ficheiro /robots.txt aponta para /sitemap.xml. O mapa inclui a página inicial, o guia, os termos e a privacidade. As respostas da API têm indicação de não indexação na configuração da Vercel. Esta indicação não restringe o acesso à API.

### Depois de publicar

1. Abrir a [Search Console](https://search.google.com/search-console), adicionar a propriedade de domínio desdobra1x2.pt e copiar o TXT apresentado para o fornecedor que gere o DNS. Manter o TXT após a [verificação de propriedade](https://support.google.com/webmasters/answer/9008080?hl=pt).
2. Abrir https://www.desdobra1x2.pt/sitemap.xml e verificar que responde com XML. Submeter o endereço em Sitemaps. Usar a inspeção de URL para testar a raiz e o guia em direto, conferir o endereço canónico e pedir indexação. Ver [instruções da Google](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap).
3. Medir a cada 28 dias as páginas indexadas, impressões, cliques e taxa de cliques por página. Se ainda não aparecer um relatório Discover, continuar a acompanhar a Pesquisa. O relatório exige um volume mínimo de impressões.
4. Publicar a seguir um guia sobre concursos adiados e outro sobre as limitações das frequências. Para cada artigo usar endereço próprio, autoria verificável, fontes oficiais, data real e imagens relevantes com 1200 píxeis de largura ou mais. Acrescentar ao mapa e ao rodapé. Os separadores React ainda partilham o mesmo endereço.

Evitar promessas de lucro, notícias copiadas e títulos que insinuem números garantidos. Distinguir publicidade de conteúdo editorial. Consultar as [recomendações do Discover](https://developers.google.com/search/docs/appearance/google-discover) e as [políticas de conteúdo](https://support.google.com/websearch/answer/9982767?hl=pt).

## 02 · Como transferir o domínio .pt?

Se pretendes mudar quem cobra a renovação, transfere a gestão. Se queres trocar de alojamento, podes manter o registador. Se o proprietário mudar, precisas de uma transferência de titularidade. O registo histórico do projeto indica Dominios.pt. Confirma no painel do .PT qual é a entidade gestora atual e onde estão os servidores DNS.

### Mudar de registador e manter o site

1. Confirma a titularidade, o acesso ao e-mail do titular, a data de renovação e os custos do novo registador, incluindo DNS e correio. Ativa a autenticação de dois fatores nas contas envolvidas. Evita fazer a mudança perto da expiração.
2. Guarda uma cópia da zona DNS completa e dos servidores de nomes. Inclui A, AAAA, CNAME, MX, TXT, SPF, DKIM, DMARC, CAA, verificações da Google e Vercel. Regista o estado de DNSSEC e dos registos DS. Confirma que o fornecedor antigo mantém a zona depois da transferência.
3. Se a zona deixar de existir com a mudança, cria e verifica primeiro a zona no novo fornecedor. Reduz os TTL dos registos a alterar com antecedência. Coordena a mudança de DNSSEC com os dois fornecedores para evitar falhas de validação.
4. No portal do .PT, abre o domínio, entra em Informação Geral e procura Chave de transferência. Mostra a chave e entrega-a apenas pelo canal seguro do novo registador. Este inicia a transferência de gestão. Segue as [instruções oficiais do .PT](https://www.pt.pt/pt/perguntas-frequentes/alteracoes-a-nomes-de-dominio/).
5. Se o DNS atual continuar ativo, conserva os servidores de nomes. Verifica a nova gestão, os contactos, a renovação automática, o HTTPS e o correio. Aguarda a propagação antes de cancelar o serviço antigo. Em caso de falha, repõe os registos anteriores ou os servidores de nomes ainda operacionais e confirma a cadeia DNSSEC.

### Outros tipos de mudança

- **Novo titular.** Usa o procedimento de transferência de titularidade no .PT e assegura as confirmações dos intervenientes. Revê as [regras do registo .pt](https://www.pt.pt/fotos/editor2/regras_registo_2026.pdf). Mudar o pagador da fatura não transfere a propriedade.
- **Novo alojamento.** Liga a raiz e www no destino, testa a API, o certificado, as variáveis secretas e o acesso à base. Usa os valores exatos apresentados pelo alojamento. Consulta a [gestão DNS da Vercel](https://vercel.com/docs/domains/managing-dns-records).
- **Novo nome.** Atualiza endereços canónicos, metadados, sitemap e CORS. Verifica ambos os domínios na Search Console, configura redirecionamentos permanentes página a página durante pelo menos um ano e usa a mudança de endereço. Segue o [guia de migração da Google](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes). Se mantiveres o nome, dispensa este passo.

## 03 · Como implementar publicidade?

Começa por confirmar o plano de alojamento. A Vercel reserva Hobby a utilização pessoal não comercial. Antes de vender espaço, confirma as [regras de utilização](https://vercel.com/docs/limits/fair-use-guidelines) e escolhe um plano ou alojamento compatível. Não foi contratado nenhum serviço.

### Opção preparada · Patrocínio direto

O componente Patrocinio apresenta uma ligação de texto identificada como Publicidade entre o conteúdo e o rodapé. Fica fora das Raspadinhas. Não carrega scripts, píxeis nem cookies do parceiro. A ligação usa HTTPS, omite a referência da página e identifica o patrocínio para os motores de pesquisa.

1. Seleciona uma entidade adequada ao público adulto, preferencialmente fora do setor das apostas. Revê o destino, o conteúdo, os direitos de utilização e o contrato. Define duração, preço, faturação e data de remoção. Não prometas contagens de cliques que o bloco não mede.
2. Num ambiente de teste com alojamento compatível, define VITE_PATROCINIO_NOME com o texto público aprovado, VITE_PATROCINIO_URL com o destino HTTPS e VITE_PATROCINIO_ATIVO com o valor true. Estas variáveis são públicas. Nunca incluas credenciais ou identificadores dos visitantes.
3. Gera nova compilação. Confirma a identificação do anúncio, o destino e a ausência de pedidos ao parceiro antes do clique. Testa em telemóvel e computador. Para desligar, retira a variável de ativação e volta a publicar.

### Alternativa futura · Google AdSense

1. Verifica as [restrições para publicadores](https://support.google.com/adsense/answer/10437795?hl=pt). Portugal não consta das exceções indicadas para conteúdo de jogos de azar online a dinheiro. A classificação depende do conteúdo. A geração e análise de apostas merecem revisão específica. Pode haver anúncios limitados ou nenhum. Não assumir aprovação.
2. Após confirmar elegibilidade e alojamento, adiciona o domínio no AdSense, verifica a propriedade pelo [método indicado na conta](https://support.google.com/adsense/answer/7584263?hl=pt) e pede revisão. Se aplicável, copia a linha real do [ads.txt](https://support.google.com/adsense/answer/12171612?hl=pt) para frontend/public/ads.txt. Confirma que o domínio raiz conduz ao ficheiro.
3. Antes de carregar anúncios, revê a privacidade e configura uma [plataforma de consentimento certificada pela Google](https://support.google.com/adsense/answer/13554020) adequada ao EEE. Para o projeto, bloquear scripts até aceitação e permitir recusa e revogação. Testa ambos os percursos. Evita anúncios junto aos botões de gerar e conferir.
4. Avalia mensalmente receita líquida, custos, legibilidade e tempo de carregamento. Sem aprovação ou consentimento adequado, mantém a integração desligada. O código entregue não inclui AdSense.

## 04 · Plano móvel para Google Play e App Store

O primeiro investimento deve ser a avaliação das regras das lojas. Uma aplicação que sugere apostas pode ser classificada como facilitadora de jogo a dinheiro mesmo sem processar pagamentos. O aviso 18+ não resolve por si só esta questão.

### Fase 0 · Decidir se o produto pode ser distribuído

- Rever a [política da Google Play para jogo a dinheiro](https://support.google.com/googleplay/android-developer/answer/9877032?hl=pt) e as [regras da Apple](https://developer.apple.com/app-store/review/guidelines/), sobretudo 4.2, 5.1 e 5.3. Avaliar com aconselhamento especializado a disponibilidade em Portugal, as licenças e os direitos sobre marcas, imagens e dados dos sorteios.
- Criar uma lista de funcionalidades com classificação de risco. Para uma primeira avaliação, propor resultados históricos, calendário, leitura de regras e avisos de atraso. Avaliar separadamente conferência, previsões, geradores, desdobramentos, publicidade, donativos e leitura de bilhetes. Excluir pagamentos, compra de apostas e encaminhamento para operadores da primeira versão.
- Se a loja exigir enquadramento de operador, suspender essa via até obter autorizações. A Apple exige licenças, restrições geográficas e distribuição gratuita para aplicações que oferecem lotarias ou jogo a dinheiro. A Google exige elegibilidade e aprovação nos casos aplicáveis. Manter a versão web se não houver uma via viável.

### Fase 1 · Desenho e arquitetura

1. Prototipar navegação, resultado pendente, arquivo e seleção de concurso. Validar com utilizadores adultos e leitores de ecrã. Escolher duas funções com valor próprio no telemóvel, como favoritos locais e leitura offline com a hora da última sincronização.
2. Avaliar React Native com Expo e TypeScript para Android e iOS. Reutilizar contratos da API, validações e cálculo puro. Os componentes HTML, o CSS e a leitura por canvas precisam de adaptação. Evitar um simples invólucro do site. Usar a API FastAPI por HTTPS, com configuração separada por ambiente.
3. Definir o identificador das aplicações, ambientes de teste e produção, versões, assinatura e custódia das chaves. Atribuir o acesso mínimo à equipa. Não embutir segredos de servidor. Selecionar mecanismos de distribuição de testes antes de pagar por infraestrutura.
4. Especificar a cache local com data de recolha, identificação de dados antigos e invalidação após novo concurso. Não guardar fotografias. A função de fotografia fica fora da primeira versão até existir uma solução local validada em português nos dois sistemas.

## 05 · Testar e publicar nas duas lojas

### Fase 2 · Preparar uma versão de teste

1. Implementar apenas o âmbito aprovado. Testar datas em Europe/Lisbon, mudança de ano, concurso anterior, respostas em atraso e falha da Santa Casa. Exigir a identificação do concurso para qualquer conferência. Incluir os avisos de aleatoriedade, ausência de garantia e jogo responsável.
2. Ensaiar perda de rede, recuperação, tipos de letra grandes, alto contraste, VoiceOver e TalkBack em equipamentos reais. Validar a eliminação de dados locais, os dados transmitidos pelos SDK e o funcionamento sem permissões opcionais. Não pedir acesso à câmara se a versão não a utilizar.
3. Preparar página de suporte, política de privacidade móvel, contactos, descrição em pt-PT e capturas reais. Declarar a classificação etária e todos os dados recolhidos. Preparar notas de revisão sobre as fontes, os limites da aplicação e o acesso a recursos protegidos.

### Fase 3 · Android

- Criar e verificar a [conta da Play Console](https://support.google.com/googleplay/android-developer/answer/6112435?hl=pt). A taxa publicada é de 25 USD, uma só vez. Verificar as exigências da conta, dispositivo, organização e versão de Android de destino em vigor na submissão.
- Gerar Android App Bundle assinado, configurar Play App Signing, ficha, declarações de segurança dos dados, público, anúncios e distribuição territorial. Fazer teste interno e depois fechado. Para contas pessoais criadas após 13 de novembro de 2023, prever [pelo menos 12 participantes inscritos continuamente durante 14 dias](https://support.google.com/googleplay/android-developer/answer/14151465?hl=pt) antes de pedir acesso a produção. Guardar o feedback e as correções.

### Fase 4 · iOS e lançamento

- Aderir ao [Apple Developer Program](https://developer.apple.com/help/account/membership/program-enrollment), com referência de 99 USD por ano ou equivalente local. Preparar Mac com Xcode compatível ou compilação gerida, certificados, perfis, App Store Connect, declaração de privacidade e requisitos de SDK. Testar no [TestFlight](https://developer.apple.com/testflight/) e submeter para revisão.
- Publicar gradualmente se aprovado. Monitorizar erros, atualidade dos concursos e pedidos de suporte. Suspender a distribuição em caso de resultados incorretos, incidente de privacidade ou incumprimento. Preparar uma versão corretiva.
- Estimativa interna para uma pessoa após aprovação do âmbito, sem fotografia nem pagamentos, de 1 a 2 semanas de protótipo, 4 a 6 de desenvolvimento e 2 a 3 de testes. Revisão das lojas, licenças, equipamento, impostos e serviços externos ficam fora desta estimativa.

## 06 · Operação e proteção das raspadinhas

### Funcionamento entregue

A conferência por fotografia deixou de chamar a Anthropic. A palavra-passe é verificada no servidor antes de disponibilizar as instruções de análise. O pedido POST /api/raspadinhas/acesso não inclui fotografia. O navegador processa a imagem em memória e compara o total com a soma dos ganhos. O catálogo e as notícias continuam públicos.

O modelo local pode exigir um descarregamento inicial e recursos do dispositivo. A [Prompt API do Chrome](https://developer.chrome.com/docs/ai/prompt-api) tem limitações de equipamento, idioma e plataforma. O português não consta dos idiomas anunciados para o pedido ao modelo. A leitura de texto português na fotografia é experimental. Sem suporte, a análise fica indisponível. Não há recurso automático a uma API paga.

### Configuração e segurança

1. Para executar localmente, carrega backend/.env com a opção --env-file .env do Uvicorn, a partir de backend. A configuração contém apenas o verificador da palavra-passe para esta função. Não copies o ficheiro completo para outros ambientes.
2. Para criar ou renovar o verificador, executa no diretório backend o comando .\venv\Scripts\python.exe -B -m app.services.conferir_raspadinha e introduz a palavra-passe nos dois pedidos ocultos. Guarda o valor gerado na variável privada RASPADINHAS_PASSWORD_HASH do servidor. Nunca uses o prefixo VITE_ para este valor.
3. Antes de publicar, escolhe uma palavra-passe exclusiva e longa e configura o verificador na Vercel. A palavra-passe inicialmente pedida é previsível e foi exposta no chat. Sem configuração válida, o acesso fica fechado. A proteção partilhada não equivale a uma conta individual. Uma pessoa autorizada pode copiar as instruções já recebidas.
4. Usa HTTPS. Verifica recusa de senha incorreta, ausência de segredos no JavaScript e bloqueio após cinco tentativas num minuto por IP e instância. A contagem não é partilhada entre instâncias. Para utilização alargada, adotar autenticação individual e limites centralizados.
5. Antes de abrir o acesso, testar exemplos completos, desfocados, cortados e com instruções em falta. Comparar leituras com validação oficial. Guardar sempre o original. Uma leitura automática pode falhar mesmo quando os valores somam corretamente.

### Verificação da publicação

Confirmar raiz com redirecionamento para www, HTTPS válido, resposta 200 no guia e na imagem, sitemap legível, /api/health operacional e ausência de publicidade sem configuração. Conferir os registos de correio após qualquer mudança de DNS. O código móvel continua apenas planeado.
