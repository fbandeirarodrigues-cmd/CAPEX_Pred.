# Changelog — Painel CAPEX · Leste e Interior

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
