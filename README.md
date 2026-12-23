# CAPEX_Pred — Painel CAPEX · Leste e Interior

Painel HTML estático (GitHub Pages) para acompanhar o CAPEX (RF do ano, plano dos anos seguintes e prontidão dos projetos) da Sup. Leste e da Sup. Interior.

**Nenhum dado fica neste repositório (ele é público).** A planilha é lida no navegador, direto da pasta do OneDrive.

## Como usar
1. Abra o painel no Chrome ou no Edge (https do GitHub Pages ou `python -m http.server` local; não funciona abrindo o arquivo direto do disco).
2. Clique em **📁 Conectar pasta** e escolha a pasta **2027_CAPEX** no OneDrive, ou uma pasta acima dela. O acompanhamento (`capex2027_acompanhamento.json`) é gravado sempre na pasta da planilha de CAPEX, para que todos usem o mesmo arquivo, mesmo que a pasta de cima tenha outro nome em cada computador.
3. Marque **Permitir em todas as visitas**: nas próximas vezes a pasta abre sozinha.
4. O painel pega a planilha mais recente com “capex” e “2027” no nome. Se houver mais de uma, escolha na lista ao lado do botão.

Sem Chrome/Edge: use **Modo alternativo** (lê a pasta, não grava) ou **📄 Abrir planilha**.

## Abas (menu à esquerda)
| Aba | Planilha procurada na pasta (pelo nome) |
|---|---|
| Saldo | arquivo com “saldo” no nome (aba BI) |
| Compromisso | arquivo com “compromisso” no nome |
| CAPEX › Projetos RF 2027 | arquivo com “capex” no nome (sem “CAOP”) |
| CAPEX › Orçado × Realizado 2026 | arquivo com “CAOP” no nome |
| Nível de PEP | arquivo com “PEP” no nome |

## Arquivos
- `index.html` — página do painel.
- `assets/painel.js` — aba CAPEX › Projetos RF 2027 (leitura, filtros, gráficos, tabela e acompanhamento).
- `assets/abas.js` — menu lateral e abas Saldo, Compromisso, Orçado × Realizado e Nível de PEP.
- `assets/painel.css` — visual (paleta Águas do Rio / Aegea).
- `assets/pasta-conectada.js` — conexão com a pasta (File System Access API).
- `assets/xlsx.full.min.js` — SheetJS 0.18.5 (Apache-2.0), leitura de .xlsx.

## Colunas esperadas
O painel aceita os dois formatos da planilha de projetos (a ordem das colunas não importa):
- **Formato atual (um ano por coluna):** Bloco, Superintendência, Unidade (Cidade/Distrito), Projeto, Grupo Macro, ID SAC, PEP, Descrição, Descrição Sup, Tipo de Projeto, Responsabilidade PEP, Cesta Projeto, 2027, 2028, 2029, 2030, 2031, Contratado, Projeto Engenharia, Desapropriação, Licenças. A tabela mostra a **Descrição Sup** (coluna M) com o SAC.
- **Formato antigo:** Bloco, Superintendência, Unidade, Projeto, Projeto SAC, Descrição, Tipo de Projeto, Tipo Macro, Tipo AEGEA, Responsabilidade PEP, Ponto Focal Gerencial, Prioritário?, RF <ano>, RF Tri, RF 1 Sem., Contratado, Projeto Engenharia, Desapropriação, Licenças, Observações.

Histórico de versões: `CHANGELOG.md`.

## Compartilhar sem a pasta (📦 Gerar HTML)

O botão **📦 Gerar HTML** baixa um arquivo `Painel_CAPEX_dd.mm.aaaa.html` com as planilhas carregadas dentro dele. Quem recebe abre no Chrome ou no Edge, sem OneDrive e sem internet, e vê os dados daquela data.

- O arquivo é montado a partir do código-fonte do painel; só os dados mudam.
- Para atualizar, abra o gerador (no site ou na própria cópia), clique em **Trocar planilha** na base que mudou e gere de novo.
- O arquivo leva dados da empresa: mande só para quem pode vê-los e **nunca** o coloque neste repositório (o `.gitignore` bloqueia `Painel_CAPEX_*.html`).
