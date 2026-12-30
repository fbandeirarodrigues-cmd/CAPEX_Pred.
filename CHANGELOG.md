# Changelog — Painel CAPEX · Leste e Interior

## v27 — 30/12/2026
- Acompanhamento e situações salvos com uma Descrição Sup. que mudou depois na planilha voltam a aparecer: se o SAC tem uma linha só, valem para essa linha (e passam para a descrição atual no próximo salvamento); se tem várias, aparecem como aviso no pop-up.

## v26 — 30/12/2026
- Acompanhamento no modelo da skill **registro-json** (tratativas do DRE_ARREC): cada linha tem um **histórico** que só cresce, com etapa (Contratação, Projeto de engenharia, Licença, Desapropriação, Execução, Pendência), texto, data e hora e o RF do ano no momento.
- Chip **Pendente / Em andamento** na tabela e no pop-up, contando só os registros do mês atual; no mês seguinte volta a Pendente.
- Arquivo novo: `2027_CAPEX/Registros JSON/capex2027_registros.json`, criado na primeira gravação. O texto de acompanhamento antigo entra como primeiro registro de cada linha (o arquivo antigo não é apagado).
- Gravação segura entre pessoas e entre abas (trava Web Locks); JSON corrompido não é sobrescrito.
- Sem pasta conectada, ou numa cópia do "Gerar HTML", os registros ficam somente leitura.
- CSV: colunas Status do mês, Etapa, Último registro e Histórico.

## v25 — 30/12/2026
- Cabeçalho no mesmo padrão do menu lateral: degradê Azul Mar sombra → Azul Mar (#111799 → #0027BD), filete Turquesa (#17E3CB) embaixo e textos auxiliares em Turquesa.

## v24 — 30/12/2026
- Menu lateral no padrão da skill **menu-lateral** (painel DRE_ARREC v3.21.0): fundo Azul Mar sombra (#111799), aba ativa em pílula Azul Mar (#0027BD) com filete Turquesa, ícones de traço, grupos "Execução" (Saldo, Compromisso) e "Planejamento" (CAPEX, Nível de PEP) e rodapé "Superintendência Leste".
- Recolhido, o menu mostra só os ícones. No celular continua a barra no topo; não sai na impressão.

## v23 — 30/12/2026
- Paleta oficial da skill **cores-aguas** aplicada: bloco de cores completo no CSS e nenhuma cor fora da paleta.
- Leste em marinho (#1A2740) e Interior em azul (#176b9c) nos gráficos; selos Leste (informativo) e Interior (água) da tabela de estados.
- Aba ativa e destaques do menu em ciano (#16a5b8); fundo do menu em navy (#102840).
- Faixa de pasta, N/A, vazio e notas passam a usar as cores de estado da paleta.

## v22 — 23/12/2026
- Novo botão **📦 Gerar HTML** no topo: gera um arquivo .html único, com as planilhas carregadas (Projetos RF, Saldo, Compromisso, Orçado × Realizado e Nível de PEP) e, se marcado, o acompanhamento. Abre no Chrome/Edge sem a pasta do OneDrive e sem internet.
- O arquivo é montado a partir do código-fonte original do painel (não da tela); só os dados mudam. Ele leva o próprio gerador: na cópia dá para trocar uma planilha e gerar de novo.
- “Trocar planilha” confere se o arquivo é a planilha certa daquela aba antes de aceitar.
- Na cópia, o acompanhamento começa com o que veio dentro dela e o que for escrito fica só naquele navegador.

## v21 — 19/12/2026
- Corrigido: o acompanhamento era um só por SAC, então escrever na linha “IMPLANTAÇÃO BOOSTER'S” trocava o texto da linha “SAA IPUCA” (as duas são do LB1.603). Agora **cada linha tem o próprio acompanhamento** (SAC + Descrição Sup.), como já acontecia com as listas de situação.
- Textos gravados antes, por SAC, continuam aparecendo na linha certa quando dá para saber qual é (a gravação guardava a Descrição Sup. desde a v17, ou o SAC tem uma linha só). Ao salvar essa linha, o texto antigo passa para a entrada da linha.
- Quando não dá para saber a linha (texto antigo de um SAC com várias linhas), o pop-up mostra o texto antigo num aviso, com o botão “Copiar para esta linha”.
- Planilha no formato antigo (sem Descrição Sup.) continua com o acompanhamento por SAC.

## v20 — 19/12/2026
- Pop-up do projeto: **Contratado, Projeto de engenharia, Desapropriação e Licenças viram listas editáveis**.
  - Contratado: Em andamento, Não, Sim, N/A. Projeto de engenharia, Desapropriação e Licenças: Sim, Não, N/A. Se a planilha tiver outro valor (ex.: Parcial, vazio), ele continua na lista.
  - A alteração é gravada na hora no mesmo arquivo do acompanhamento (`2027_CAPEX/capex2027_acompanhamento.json`), **por linha** (SAC + Descrição Sup.), sem mexer na planilha. Sem pasta conectada, fica só no navegador.
  - Indicadores, gráficos, pontos de atenção, tabela e CSV passam a usar o valor alterado. Na tabela, a célula alterada ganha um “●” (passe o mouse para ver o valor da planilha); no pop-up aparece “Planilha: …” com o botão “voltar ao da planilha”.
  - Trocar uma situação não apaga o texto do acompanhamento que ainda não foi salvo.

## v19 — 19/12/2026
- Projetos RF: filtros **Superintendência**, **Tipo de projeto** (Tipo AEGEA no formato antigo) e **Cesta do projeto** (Ponto focal no formato antigo) com seleção múltipla. Agora todos os filtros da aba aceitam mais de uma opção, menos Prioritário (formato antigo).
- Clicar numa barra dos gráficos continua filtrando (marca só aquela opção; clicar de novo desmarca).

## v18 — 19/12/2026
- Projetos RF: filtro **Grupo Macro** (Tipo Macro no formato antigo) com seleção múltipla, igual a Bloco e Responsabilidade.

## v17 — 19/12/2026
- Projetos RF: a coluna “Projeto” da tabela passa a mostrar a **Descrição Sup.** (coluna M da planilha), com o SAC em cima. Linhas do mesmo SAC agora se distinguem (ex.: LB1.612 → TAC ETA MARAMBAIA, TAC ETA TNAGUÁ, TAC APOLO). Ordenar pela coluna usa a Descrição Sup.
- O mesmo texto aparece nos Pontos de atenção e no título do pop-up; a Descrição original fica logo abaixo do título quando é diferente.
- A busca encontra também a Descrição Sup.; o CSV ganhou a coluna “Descrição Sup”.
- Planilha no formato antigo (sem a coluna) continua mostrando a Descrição.

## v16 — 18/12/2026
- O acompanhamento (`capex2027_acompanhamento.json`) passa a ser gravado **sempre na pasta da planilha de CAPEX (2027_CAPEX)**, qualquer que seja a pasta conectada: a própria 2027_CAPEX ou uma pasta acima dela. Assim todos usam o mesmo arquivo, mesmo quando a pasta de cima tem outro nome em cada computador.
- Acompanhamentos gravados antes em outra pasta (ex.: na “Planejamento Leste - 2027”) são lidos e entram no arquivo da 2027_CAPEX no próximo salvamento; o arquivo antigo não é apagado.
- A faixa laranja agora só aparece quando a pasta conectada não tem a planilha de CAPEX. Textos de ajuda atualizados.
- Planilha incompleta (OneDrive ainda baixando) é recusada com aviso, em vez de travar a página.

## v15 — 18/12/2026
- Projetos RF: o painel lê o **novo formato da planilha** (um ano por coluna, de 2027 a 2031), sem deixar de ler o formato antigo (RF 2027, RF Tri, RF 1 Sem.).
  - Indicadores: RF 2027, Plano 2028, Plano 2029–2031, Total 2027–2031, Contratado ou em andamento e Sem contratação.
  - O gráfico de cadência (trimestre/semestre) dá lugar ao **CAPEX por ano**, separado por superintendência.
  - Sem Tipo AEGEA, o gráfico e o filtro usam **Tipo de projeto**; sem Ponto focal, usam **Cesta do projeto**. O filtro Prioritário some quando a planilha não tem a coluna. “Tipo Macro” aparece como “Grupo Macro”.
  - Tabela: colunas 2028 a 2031 no lugar de RF tri / 1º sem / 2º sem. Opcionais no botão Colunas: Total 2027–2031, Unidade, Grupo Macro e PEP.
  - Pop-up: valores de cada ano e o total; PEP e Cesta do projeto nos dados.
  - Pontos de atenção: só a regra “RF ≥ R$ 1 mi sem contratação” (não há semestre no formato novo).
  - Célula com 0 em Contratado, Projeto Engenharia, Desapropriação e Licenças conta como vazia.
- O SAC pode repetir (ex.: IB1.612 em 11 linhas): cada linha abre o próprio pop-up, e o acompanhamento continua por SAC, valendo para todas as linhas dele. Acompanhamentos já gravados continuam valendo.
- A escolha de colunas foi reiniciada uma vez (as colunas mudam conforme o formato da planilha).

## v14 — 18/12/2026
- Corrigido o erro “A planilha não tem a coluna RF <ano>” com a planilha atualizada. A leitura ficou mais tolerante: aceita a coluna escrita como “RF 2027”, “RF2027”, “RF 2027 (R$)”, “RF Ano 2027” ou com quebra de linha; procura o cabeçalho até a 30ª linha e em todas as abas (linhas de título e aba de capa não atrapalham). “RF Tri” e “RF 1 Sem.” também aceitam variações.
- Quando mesmo assim não achar, o aviso mostra o cabeçalho que encontrou em cada aba, para saber o que mudou. Arquivo vazio (OneDrive ainda baixando) tem aviso próprio.

## v13 — 17/12/2026
- Projetos RF 2027: botão **Colunas** na tabela, igual ao das outras abas. Liga e desliga cada coluna; a escolha fica guardada no navegador. Novas colunas opcionais: Unidade, Tipo de projeto e Tipo Macro. “Voltar ao padrão” restaura as colunas iniciais. A coluna Projeto fica sempre visível.
- Corrigido: em telas de 1366 px com o menu lateral aberto, a coluna Projeto ficava espremida (cerca de 7 px). Agora ela tem pelo menos 220 px; se não couber tudo, a tabela rola para o lado. Larguras das colunas ajustadas: sem rolagem a partir de 1536 px, ou em 1366 px com o menu recolhido.

## v12 — 17/12/2026
- CAPEX › Orçado × Realizado 2026: o gráfico “por grupo” agora abre agrupado por **projeto**. Cada projeto tem uma barra só, com o realizado empilhado por superintendência (Leste e Interior) e um traço marcando o orçado. Segue o filtro de Superintendência. Os outros agrupamentos (Unidade, Tipo de Projeto…) continuam no seletor.
- Percentual de desvio acima do orçado nos gráficos volta a aparecer em laranja.

## v11 — 17/12/2026
- Quando a pasta conectada não é a “Planejamento Leste - 2027”, aparece uma faixa fixa com o passo a passo para trocar (a janela de escolha costuma abrir dentro da pasta anterior; é preciso subir um nível) e um botão para conectar.
- Se a mesma pasta for escolhida de novo, a faixa avisa. Ao conectar a pasta certa, a faixa some e aparece a confirmação.

## v10 — 17/12/2026
- Corrigido: quando o painel abria em outra aba (Saldo, Compromisso, PEP ou Orçado × Realizado) e depois se ia para **CAPEX › Projetos RF 2027**, os filtros (Superintendência, Tipo Macro etc.) ficavam vazios e os indicadores e gráficos não apareciam. A causa era a troca do título do topo, que apagava o campo do ano usado pelo painel RF. Agora o título tem uma parte para cada caso e só alterna qual aparece.
- Nada mais mudou em relação à v9.

## v9 — 17/12/2026
- Aba **Saldo**: novo quadro **Saldo positivo × negativo**, com duas listas lado a lado (do maior para o menor saldo positivo; do mais negativo para o menos negativo), quantidade e total de cada lista.
- Saldo padrão = **Orçamento − Total-JCPR**, calculado por elemento PEP (Total-JCPR = real + compromisso nas linhas conferidas). No seletor “Saldo considerado” dá para usar as colunas Saldo+JCPR ou Saldo-JCPR da planilha.
- Elementos com saldo zero ficam fora das listas (o quadro informa quantos). As listas respeitam os filtros e a busca.
- O resto da aba Saldo e as outras abas ficaram iguais à v8.

## v8 — 17/12/2026
- CAPEX › Orçado × Realizado 2026: a tabela de projetos não tem mais a coluna **Unidade** e passa a ter **uma linha por descrição do projeto**, somando todas as unidades (ex.: o Projeto 205 aparece uma vez só). Foram de 555 para 137 linhas na versão RF3T26; o total não muda.
- Quando um projeto aparece nas duas superintendências, a coluna Sup. mostra “Interior / Leste”. O CSV segue o mesmo formato.
- Gráficos, filtros (inclusive o de Unidade) e as outras abas ficaram iguais à v7.

## v7 — 17/12/2026
- **Menu lateral** (à esquerda, na vertical) com as abas **Saldo**, **Compromisso**, **CAPEX** e **Nível de PEP**. O menu pode ser recolhido no botão «, e o painel lembra a última aba aberta.
- Cada aba procura a planilha dela na pasta conectada (também nas subpastas), pelo nome do arquivo: “saldo”, “compromisso”, “CAOP” e “PEP”. Se houver mais de uma, aparece uma lista para escolher. Cada aba também tem “📄 Abrir planilha”.
- **Saldo** (aba BI da planilha): filtros sup, Rep e Responsável; indicadores Orçamento, Total-JCPR, Total+JCPR, Saldo-JCPR e Saldo+JCPR com os nomes do relatório do SAP, sem alteração. Responsável com grafias diferentes só na caixa (“Yuri” × “YURI”) é juntado.
- **Compromisso**: filtros por superintendência, responsabilidade, exercício, tipo, tipo de documento e grupo macro; indicadores de valor, itens, fornecedores e projetos; resumo por fornecedor, projeto, grupo de mercadoria, classificação R4 ou mês do débito.
- **CAPEX** ganhou duas visões: “Projetos RF 2027” (o painel de antes, igual à v6) e “Orçado × Realizado 2026” (planilha CAPEX_CAOP). Na segunda, o orçado é sempre de **uma versão por vez** (RF3T26 por padrão), porque o realizado se repete em cada versão. Realizado acima do orçado aparece em laranja (desfavorável). Desvio % = (realizado − orçado) / |orçado|.
- **Nível de PEP**: contagem por nível, status geral (liberado, bloqueado, aberto) e divergência PS × IM (algum dos checks Bloco, Sup. ou Resp. = FALSO); tabela com recuo por nível.
- As tabelas das abas novas cabem na largura da tela (1280 px ou mais) e têm escolha de colunas e exportação CSV.
- O painel de Projetos RF 2027 ignora a planilha CAOP na hora de escolher o arquivo; o resto dele ficou igual à v6.

## v6 — 16/12/2026
- O acompanhamento deve ser gravado em **Planejamento Leste - 2027/capex2027_acompanhamento.json**. O painel mostra o caminho exato onde está gravando e, se a pasta conectada for outra (ex.: a subpasta “2027_CAPEX”), mostra um aviso em laranja pedindo para conectar “Planejamento Leste - 2027”.
- Ao conectar “Planejamento Leste - 2027”, a planilha continua sendo lida da subpasta, e os acompanhamentos já gravados numa subpasta são trazidos para o arquivo da pasta principal no próximo salvamento (em conflito, fica o mais recente). O arquivo antigo da subpasta não é apagado.
- Tabela, pop-up, filtros e gráficos ficaram iguais à v5.

## v5 — 16/12/2026
- Filtro **Responsabilidade** passa a aceitar mais de uma opção ao mesmo tempo, igual ao filtro Bloco (lista com caixas de marcar; “Todas” desmarca as demais).
- Os outros filtros, a tabela, o pop-up e os gráficos ficaram iguais à v4.

## v4 — 16/12/2026
- O detalhe do projeto abre em **pop-up** (janela sobre a página) em vez de abrir uma linha dentro da tabela. O pop-up mostra os valores do RF, a prontidão, a classificação e o campo de acompanhamento. Fecha no ✕, em “Fechar”, com Esc ou clicando fora. Os cartões de “Pontos de atenção” também abrem o pop-up.
- A tabela de projetos **cabe na largura da tela, sem rolar para o lado** (testado em 1280, 1366 e 1600 px): Superintendência e Bloco numa coluna só, Projeto SAC junto da descrição e ponto focal com primeiro e último nome (nome completo ao passar o mouse e no pop-up). Abaixo de 1000 px a rolagem lateral volta.
- Corrigido: o selo “vazio” das colunas de situação aparecia mais abaixo que os outros.
- A ordenação por coluna, os filtros, os gráficos, a exportação CSV e a gravação do acompanhamento ficaram iguais à v3.

## v3 — 16/12/2026
- Retirado o bloco “Observações (planilha)” do detalhe da linha da tabela. O detalhe mostra só a classificação e o acompanhamento.
- A busca e a exportação CSV continuam usando a coluna Observações da planilha; o resto ficou igual à v2.

## v2 — 16/12/2026
- Filtro **Bloco** passa a aceitar mais de um bloco ao mesmo tempo (lista com caixas de marcar; “Todos” desmarca os demais).
- Clique na barra de um gráfico e o botão “Limpar” continuam funcionando com o filtro novo.
- Os outros filtros, os gráficos, a tabela e a leitura da pasta ficaram iguais à v1.

## v1 — 16/12/2026
- Primeira versão do painel (`index.html`).
- Lê a planilha de CAPEX (ex.: `Capex_Ano_2027_LesteInterior.xlsx`) da pasta conectada **Planejamento Leste - 2027** (OneDrive), no navegador, com o botão “📁 Conectar pasta” (`assets/pasta-conectada.js`). Lembra a pasta e reconecta nas próximas visitas.
- Também abre a planilha direto pelo botão “📄 Abrir planilha”, sem conectar pasta.
- Colunas casadas pelo nome (sem depender da ordem); o ano vem da coluna `RF <ano>`.
- Superintendência normalizada (“LESTE” e “Leste” viram “Leste”); ponto focal com grafias diferentes só na caixa agrupado na grafia mais comum.
- Indicadores: RF do ano, 1º trimestre, 1º semestre, 2º semestre, RF em projetos prioritários (GRP) e RF sem contratação.
- Gráficos: cadência por superintendência, RF por Tipo AEGEA, prontidão (Contratado, Projeto de engenharia, Desapropriação, Licenças) pesada pelo RF e RF por ponto focal. Clique numa barra filtra o painel.
- Pontos de atenção: RF ≥ R$ 1 mi sem contratação (“Não” ou vazio) ou com mais de 80% no 2º semestre.
- Tabela ordenável com observações e campo de acompanhamento gravado em `capex2027_acompanhamento.json` na pasta conectada; exportação CSV do que está filtrado.
