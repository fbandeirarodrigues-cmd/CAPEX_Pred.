# Changelog — Painel CAPEX · Leste e Interior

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
