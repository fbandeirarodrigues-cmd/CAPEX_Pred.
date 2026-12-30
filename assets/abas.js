/* Menu lateral e abas Saldo, Compromisso, CAPEX (Orçado × Realizado) e Nível de PEP.
 * A visão "Projetos RF 2027" da aba CAPEX é o painel de assets/painel.js.
 * As outras visões procuram a planilha delas na pasta conectada pelo nome do arquivo. */
(function () {
  "use strict";

  const ESCOPO = "capex_pred";
  const MAX_LINHAS = 500;

  // ---------- Utilidades ----------
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  const fmtNum = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
  const fmtInt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
  const fmtBRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  const fmtPct = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
  function fmtMi(v, semRS) {
    const a = Math.abs(v), p = semRS ? "" : "R$ ";
    if (a >= 1e6) return p + (v / 1e6).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " mi";
    if (a >= 1e3) return p + (v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 0 }) + " mil";
    return p + fmtNum.format(v);
  }
  const titulo = (s) => String(s).toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
  const aviso = (t, erro) => {
    const el = $("#aviso");
    el.textContent = t; el.className = "aviso" + (erro ? " erro" : ""); el.hidden = false;
    clearTimeout(aviso.t); aviso.t = setTimeout(() => (el.hidden = true), erro ? 15000 : 7000);
  };
  const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  function chaveMes(v) { // "jan/2026" ou Date -> 202601
    if (v instanceof Date) return v.getFullYear() * 100 + v.getMonth() + 1;
    const m = String(v || "").toLowerCase().match(/^([a-zç]{3})\w*\/(\d{4})$/);
    return m ? +m[2] * 100 + MESES.indexOf(m[1]) + 1 : 0;
  }
  const rotMes = (k) => (k ? MESES[(k % 100) - 1] + "/" + Math.floor(k / 100) : "(sem data)");
  function ordemVersao(v) { // RF3T25_Oficial -> 2503
    const m = String(v).match(/RF(\d)T(\d{2})/i);
    return m ? +m[2] * 10 + +m[1] : 0;
  }

  // ---------- Definição das visões ----------
  const SUP = (v) => (v ? titulo(v) : v);
  const REP = { G: "G · GCP", O: "O · Obras", P: "P · Projetos", U: "U · Unidade" };
  const VISOES = {
    saldo: {
      nome: "Saldo", padrao: /saldo/i, dica: "“saldo” no nome", folha: /^bi$/i,
      ajustes: { sup: SUP, Rep: (v) => REP[v] || v },
      unificaCaixa: ["Responsável"],
      filtros: ["sup", "Rep", "Responsável"],
      kpis: [
        { rot: "Elementos PEP", conta: true },
        { rot: "Orçamento", soma: "Orçamento" },
        { rot: "Total-JCPR", soma: "Total-JCPR" },
        { rot: "Total+JCPR", soma: "Total+JCPR" },
        { rot: "Saldo-JCPR", soma: "Saldo-JCPR" },
        { rot: "Saldo+JCPR", soma: "Saldo+JCPR" },
      ],
      grupos: ["Responsável", "sup", "Rep", "Descrição"], somaPadrao: "Orçamento",
      colunas: ["Rep", "sup", "Nº Proj", "Responsável", "Descrição", "Elemento PEP", "Orçamento", "Real", "Compromis.", "Total-JCPR", "Saldo-JCPR", "Saldo+JCPR"],
      nota: "Os nomes das colunas de valor são os do relatório do SAP, sem alteração.",
      // Listas de saldo positivo e negativo. "calc" = Orçamento − Total-JCPR, calculado no painel.
      listasSaldo: {
        opcoes: [
          { id: "calc", rot: "Orçamento − Total-JCPR (calculado)", fn: (l, I) => (l[I("Orçamento")] || 0) - (l[I("Total-JCPR")] || 0) },
          { id: "Saldo+JCPR", rot: "Saldo+JCPR (coluna da planilha)", col: "Saldo+JCPR" },
          { id: "Saldo-JCPR", rot: "Saldo-JCPR (coluna da planilha)", col: "Saldo-JCPR" },
        ],
        mostrar: ["Nº Proj", "Descrição", "Responsável", "sup", "Elemento PEP"],
      },
    },
    compromisso: {
      nome: "Compromisso", padrao: /compromis/i, dica: "“compromisso” no nome",
      ajustes: { "Superintendência": SUP },
      derivadas: [{ nome: "Mês do débito", de: "Data do débito", fn: (v) => (v instanceof Date ? rotMes(chaveMes(v)) : ""), ordem: (v) => chaveMes(v) }],
      filtros: ["Superintendência", "Responsabilidade", "Exercício", "Tipo", "Tipo Doc.", "Grupo Macro"],
      kpis: [
        { rot: "Compromisso", soma: "Compromisso (R$)" },
        { rot: "Itens de documento", conta: true },
        { rot: "Fornecedores", distintos: "Nome do Fornecedor Geral" },
        { rot: "Projetos", distintos: "Nº Projeto" },
      ],
      grupos: ["Nome do Fornecedor Geral", "Descrição SAP do Projeto", "Descrição Grupo de Mercadoria", "Classificação R4", "Mês do débito", "Responsabilidade", "PEP Nível 2 (Descrição)"],
      somaPadrao: "Compromisso (R$)",
      colunas: ["Superintendência", "Responsabilidade", "Nº doc. + Item", "Tipo", "Denominação", "Nome do Fornecedor Geral", "Descrição SAP do Projeto", "Compromisso (R$)", "Data do débito"],
    },
    caop: {
      nome: "CAPEX · Orçado × Realizado", padrao: /caop/i, dica: "“CAOP” no nome", especial: "caop",
      ajustes: { "Superintendência": SUP },
      filtros: ["Superintendência", "Unidade", "Grupo Macro", "Responsabilidade PEP", "Tipo de Projeto"],
      grupos: ["Projeto com Descrição", "Unidade", "Tipo de Projeto", "Responsabilidade PEP", "Grupo Macro", "Superintendência"],
    },
    pep: {
      nome: "Nível de PEP", padrao: /(^|[^a-z])pep([^a-z]|$)/i, dica: "“PEP” no nome",
      ajustes: { "Superintendência": SUP },
      derivadas: [{
        nome: "Divergência PS × IM", de: "Check Bloco (PS vs IM)",
        fnLinha: (l, idx) => (["Check Bloco (PS vs IM)", "Check Sup. (PS vs IM)", "Check Resp. (PS vs IM)"].some((c) => idx[c] >= 0 && norm(l[idx[c]]) === "falso") ? "Sim" : "Não"),
      }],
      filtros: ["Superintendência", "Empresa", "Nível", "Gestão", "Status Geral", "Divergência PS × IM", "Tipo de Projeto"],
      kpis: [
        { rot: "Elementos PEP", conta: true },
        { rot: "PEP Liberado", contaSe: ["Status Geral", "PEP Liberado"] },
        { rot: "PEP Bloqueado", contaSe: ["Status Geral", "PEP Bloqueado"], alerta: true },
        { rot: "PEP Aberto", contaSe: ["Status Geral", "PEP Aberto"] },
        { rot: "Com divergência PS × IM", contaSe: ["Divergência PS × IM", "Sim"], alerta: true },
      ],
      grupos: ["Nível", "Status Geral", "Gestão", "Tipo de Projeto", "Classificação R4", "Município/Distrito", "Status", "Divergência PS × IM"],
      somaPadrao: "cont",
      colunas: ["Nível", "Elemento PEP", "Denominação do Elemento PEP", "Superintendência", "Gestão", "Status Geral", "Tipo de Projeto", "ID SAC", "Município/Distrito", "Divergência PS × IM"],
      recuo: "Nível", recuoCol: "Denominação do Elemento PEP",
    },
  };
  const COLS_CODIGO = /c[oó]d|(^|\s)n[º°o](\.|\s|$)|\bid\b|\bano\b|\bm[eê]s\b|matr|cpf|cnpj|\bpep\b|elemento|centro|conta|ordem|pedido|\bitem\b|n[ií]vel|exerc|material|classe|financiamento|empresa2|contrato|grupo de mercad/i;

  // ---------- Menu ----------
  const ABAS = [
    { id: "saldo", nome: "Saldo", grupo: "Execução", icone: '<path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1V7z"/><path d="M4 7l11-3v3"/><circle cx="16" cy="13.5" r="1.3"/>' },
    { id: "compromisso", nome: "Compromisso", grupo: "Execução", icone: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>' },
    { id: "capex", nome: "CAPEX", grupo: "Planejamento", icone: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>' },
    { id: "pep", nome: "Nível de PEP", grupo: "Planejamento", icone: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>' },
  ];
  let ativa = "capex";
  let subCapex = localStorage.getItem(ESCOPO + "__sub_capex") || "rf";
  let pasta = null;
  const EST = {};
  for (const id of Object.keys(VISOES)) EST[id] = { arquivos: [], base: null, busca: "", filtros: {}, grupo: "", soma: "", filtroGrupo: null, ordem: null, buffer: null, origem: null, colsVisiveis: null, versao: "" };

  function montaMenu() {
    const nav = $("#menuAbas");
    nav.innerHTML = ABAS.map((a, i) =>
      (i === 0 || ABAS[i - 1].grupo !== a.grupo ? `<div class="menu-grupo">${esc(a.grupo)}</div>` : "") +
      `<button type="button" class="menu-item" data-aba="${a.id}" title="${esc(a.nome)}">
        <svg class="menu-icone" viewBox="0 0 24 24" aria-hidden="true">${a.icone}</svg><span class="menu-nome">${esc(a.nome)}</span></button>`).join("");
    nav.addEventListener("click", (ev) => { const b = ev.target.closest("[data-aba]"); if (b) mostra(b.dataset.aba); });
    $("#btnRecolher").addEventListener("click", () => {
      const rec = document.body.classList.toggle("menu-recolhido");
      localStorage.setItem(ESCOPO + "__menu_recolhido", rec ? "1" : "");
    });
    if (localStorage.getItem(ESCOPO + "__menu_recolhido")) document.body.classList.add("menu-recolhido");

    // Seções das visões (Saldo, Compromisso e PEP viram abas; CAOP fica dentro da aba CAPEX).
    for (const id of ["saldo", "compromisso", "pep"]) {
      const sec = document.createElement("section");
      sec.id = "aba-" + id; sec.className = "aba"; sec.hidden = true;
      $("main").appendChild(sec);
      montaVisao(id, sec);
    }
    const capex = $("#aba-capex");
    const sub = document.createElement("div");
    sub.className = "sub-abas";
    sub.innerHTML = `<button type="button" data-sub="rf">Projetos RF 2027</button><button type="button" data-sub="caop">Orçado × Realizado 2026</button>`;
    capex.prepend(sub);
    const rf = document.createElement("div");
    rf.id = "capex-rf";
    while (sub.nextSibling) rf.appendChild(sub.nextSibling);
    capex.appendChild(rf);
    const caop = document.createElement("div");
    caop.id = "capex-caop"; caop.hidden = true;
    capex.appendChild(caop);
    montaVisao("caop", caop);
    sub.addEventListener("click", (ev) => { const b = ev.target.closest("[data-sub]"); if (b) { subCapex = b.dataset.sub; localStorage.setItem(ESCOPO + "__sub_capex", subCapex); mostra("capex"); } });
  }

  function mostra(id) {
    if (!ABAS.some((a) => a.id === id)) id = "capex";
    ativa = id;
    for (const a of ABAS) { const s = $("#aba-" + a.id); if (s) s.hidden = a.id !== id; }
    $$(".menu-item").forEach((b) => b.classList.toggle("ativo", b.dataset.aba === id));
    // O título tem duas partes: a do painel RF (com o ano, que painel.js atualiza) e a das outras abas.
    // Só alterna qual aparece; nunca apaga a parte do RF.
    const tRF = $("#tituloRF"), tAba = $("#tituloAba");
    const rfVisivel = id === "capex" && subCapex === "rf";
    if (id === "capex") {
      $("#capex-rf").hidden = subCapex !== "rf";
      $("#capex-caop").hidden = subCapex !== "caop";
      $$(".sub-abas [data-sub]").forEach((b) => b.classList.toggle("ativo", b.dataset.sub === subCapex));
    }
    tRF.hidden = !rfVisivel;
    tAba.hidden = rfVisivel;
    if (!rfVisivel) tAba.textContent = (id === "capex" ? VISOES.caop.nome : VISOES[id].nome) + " · Leste e Interior";
    $("#fonte").hidden = !rfVisivel;
    $("#selArquivo").classList.toggle("oculto-aba", !rfVisivel);
    const v = visaoAtiva();
    if (v) render(v);
    document.title = (rfVisivel ? tRF.textContent : tAba.textContent);
    localStorage.setItem(ESCOPO + "__aba", id);
    if (location.hash !== "#" + id) history.replaceState(null, "", "#" + id);
  }
  const visaoAtiva = () => (ativa === "capex" ? (subCapex === "caop" ? "caop" : null) : ativa);
  const secao = (id) => (id === "caop" ? $("#capex-caop") : $("#aba-" + id));

  // ---------- Estrutura de uma visão ----------
  function montaVisao(id, sec) {
    const V = VISOES[id];
    const caop = V.especial === "caop";
    sec.innerHTML = `
      <div class="aba-barra">
        <div class="aba-fonte" data-fonte>Nenhuma planilha carregada</div>
        <div class="aba-acoes">
          <select data-arquivo hidden title="Planilha da pasta"></select>
          <select data-folha hidden title="Aba da planilha"></select>
          <label class="btn-sec">📄 Abrir planilha<input type="file" accept=".xlsx,.xls" data-inp hidden></label>
        </div>
      </div>
      <div data-vazio class="vazio-aba">
        <h2>${esc(V.nome)}</h2>
        <p>Nenhuma planilha encontrada. Ao conectar a pasta (a 2027_CAPEX ou uma pasta acima dela), esta visão usa o arquivo .xlsx mais recente com ${V.dica} (também em subpastas).</p>
        <p>Você também pode abrir a planilha direto em “📄 Abrir planilha”.</p>
      </div>
      <div data-conteudo hidden>
        <section class="filtros" data-filtros></section>
        <section class="kpis" data-kpis></section>
        ${V.listasSaldo ? `<section class="cartao">
          <div class="agrupa-topo">
            <h3>Saldo positivo × negativo</h3>
            <label>Saldo considerado <select data-saldo-base>${V.listasSaldo.opcoes.map((o) => `<option value="${esc(o.id)}">${esc(o.rot)}</option>`).join("")}</select></label>
          </div>
          <p class="nota" data-saldo-nota></p>
          <div class="listas-saldo">
            <div class="lista-saldo pos"><div class="lista-topo"><b>Saldo positivo</b><span data-pos-resumo></span></div><div class="lista-corpo" data-pos></div></div>
            <div class="lista-saldo neg"><div class="lista-topo"><b>Saldo negativo</b><span data-neg-resumo></span></div><div class="lista-corpo" data-neg></div></div>
          </div>
        </section>` : ""}
        ${caop ? `<section class="cartao"><h3>Orçado × Realizado por mês</h3><p class="nota" data-nota-mes></p><div data-grafico-mes></div></section>` : ""}
        <section class="cartao">
          <div class="agrupa-topo">
            <h3>${caop ? "Orçado × Realizado por grupo" : "Resumo"}</h3>
            <label>Agrupar por <select data-grupo></select></label>
            ${caop ? "" : `<label>Somar <select data-soma></select></label>`}
          </div>
          <p class="nota" data-nota-grafico>Clique numa barra para filtrar a tabela. Mostra os 15 maiores; o resto entra em “Outros”.</p>
          <div data-grafico></div>
        </section>
        <section class="cartao">
          <div class="tabela-topo">
            <h3>${caop ? "Projetos" : "Linhas"} <span class="selo-info" data-qtd></span></h3>
            <div class="tabela-acoes">
              <span class="filtro-ativo" data-filtro-ativo hidden></span>
              <input type="search" data-busca placeholder="Buscar…" class="busca-aba">
              ${caop ? "" : `<div class="multi" data-colunas><button type="button" class="multi-btn btn-colunas">Colunas</button><div class="multi-painel multi-direita" hidden></div></div>`}
              <button type="button" class="btn-sec" data-csv>⬇ CSV</button>
            </div>
          </div>
          <div class="tabela-rolagem ${caop ? "" : "generica"}"><table><thead></thead><tbody></tbody><tfoot></tfoot></table></div>
          <p class="nota" data-nota-tabela></p>
        </section>
      </div>`;

    $("[data-inp]", sec).addEventListener("change", async (ev) => {
      const f = ev.target.files && ev.target.files[0];
      if (!f) return;
      await carregaBuffer(id, await f.arrayBuffer(), { tipo: "arquivo", nome: f.name, modificado: new Date(f.lastModified) });
      ev.target.value = "";
    });
    $("[data-arquivo]", sec).addEventListener("change", (ev) => { const it = EST[id].arquivos[+ev.target.value]; if (it) carregaItem(id, it); });
    $("[data-folha]", sec).addEventListener("change", (ev) => {
      const e = EST[id];
      e.base = lerTabela(e.buffer, +ev.target.value, V);
      prepara(id);
    });
    $("[data-grupo]", sec).addEventListener("change", (ev) => { EST[id].grupo = ev.target.value; EST[id].filtroGrupo = null; render(id); });
    const soma = $("[data-soma]", sec);
    if (soma) soma.addEventListener("change", (ev) => { EST[id].soma = ev.target.value; render(id); });
    $("[data-busca]", sec).addEventListener("input", (ev) => { EST[id].busca = ev.target.value; render(id); });
    $("[data-csv]", sec).addEventListener("click", () => exportaCsv(id));
    sec.addEventListener("change", (ev) => {
      const t = ev.target, e = EST[id];
      if (t.dataset.vf != null) {
        const c = t.dataset.vf;
        e.filtros[c] = $$(`input[data-vf="${c}"]:checked`, sec).map((i) => i.value);
        const todos = $(`input[data-vf-todos="${c}"]`, sec);
        if (todos) todos.checked = !e.filtros[c].length;
        rotuloMulti(sec, c, e.filtros[c]);
        render(id);
      } else if (t.dataset.vfTodos != null) {
        const c = t.dataset.vfTodos;
        e.filtros[c] = [];
        $$(`input[data-vf="${c}"]`, sec).forEach((i) => (i.checked = false));
        t.checked = true;
        rotuloMulti(sec, c, []);
        render(id);
      } else if (t.dataset.saldoBase != null) {
        e.saldoBase = t.value; renderListasSaldo(id);
      } else if (t.dataset.versao != null) {
        e.versao = t.value; render(id);
      } else if (t.dataset.col != null && t.type === "checkbox") {
        e.colsVisiveis = $$("input[data-col]", sec).filter((i) => i.checked).map((i) => +i.value);
        renderTabela(id);
      }
    });
    sec.addEventListener("click", (ev) => {
      const e = EST[id];
      const bar = ev.target.closest("[data-grupo-valor]");
      if (bar) { const v = bar.dataset.grupoValor; e.filtroGrupo = e.filtroGrupo === v ? null : v; render(id); return; }
      if (ev.target.closest("[data-limpa-grupo]")) { e.filtroGrupo = null; render(id); return; }
      if (ev.target.closest("[data-limpar]")) { e.filtros = {}; e.filtroGrupo = null; e.busca = ""; $("[data-busca]", sec).value = ""; montaFiltros(id); render(id); return; }
      const th = ev.target.closest("th[data-ordem]");
      if (th) {
        const c = th.dataset.ordem;
        const num = th.classList.contains("num");
        e.ordem = e.ordem && e.ordem.col === c ? { col: c, dir: -e.ordem.dir } : { col: c, dir: num ? -1 : 1 };
        renderTabela(id);
      }
    });
  }

  function rotuloMulti(sec, c, marcados) {
    const btn = $(`[data-vf-box="${CSS.escape(c)}"] .multi-btn`, sec);
    if (!btn) return;
    btn.textContent = !marcados.length ? "Todos" : marcados.length <= 2 ? marcados.join(", ") : marcados.length + " selecionados";
    btn.title = marcados.join(", ");
    btn.classList.toggle("ativo", marcados.length > 0);
  }

  // ---------- Leitura ----------
  function lerTabela(buffer, iFolha, V) {
    if (window.planilhaCompleta && !window.planilhaCompleta(buffer)) throw new Error("O arquivo chegou incompleto (o OneDrive ainda pode estar baixando ou sincronizando). Espere terminar — ou clique com o botão direito › “Sempre manter neste dispositivo” — e recarregue a página.");
    const wb = XLSX.read(buffer, { type: "array", cellDates: true });
    if (iFolha == null) {
      iFolha = 0;
      if (V.folha) { const i = wb.SheetNames.findIndex((n) => V.folha.test(n)); if (i >= 0) iFolha = i; }
    }
    const nomeFolha = wb.SheetNames[iFolha] || wb.SheetNames[0];
    const m = XLSX.utils.sheet_to_json(wb.Sheets[nomeFolha], { header: 1, defval: null, raw: true });
    let iCab = 0, melhor = -1;
    for (let i = 0; i < Math.min(15, m.length); i++) {
      const n = (m[i] || []).filter((c) => typeof c === "string" && c.trim()).length;
      if (n > melhor) { melhor = n; iCab = i; }
    }
    const cab = m[iCab] || [];
    const brutas = m.slice(iCab + 1).filter((l) => l && l.some((c) => c != null && c !== ""));
    const nCol = Math.max(cab.length, ...brutas.slice(0, 200).map((l) => l.length), 0);
    const vistos = {};
    let cols = [];
    for (let c = 0; c < nCol; c++) {
      let nome = cab[c] == null || String(cab[c]).trim() === "" ? "Coluna " + (c + 1) : String(cab[c]).trim();
      if (vistos[nome]) nome += " (" + ++vistos[nome] + ")"; else vistos[nome] = 1;
      const vals = brutas.map((l) => l[c]).filter((v) => v != null && v !== "");
      if (!vals.length) continue;
      const nums = vals.filter((v) => typeof v === "number").length;
      const datas = vals.filter((v) => v instanceof Date).length;
      let tipo = "t";
      if (datas / vals.length >= 0.6) tipo = "d";
      else if (nums / vals.length >= 0.6) tipo = COLS_CODIGO.test(nome) ? "c" : "n";
      cols.push({ nome, tipo, src: c });
    }
    const ajustes = V.ajustes || {};
    let linhas = brutas.map((l) => cols.map((col) => {
      let v = l[col.src];
      if (col.tipo === "n") v = typeof v === "number" ? v : Number(String(v == null ? "" : v).replace(/\./g, "").replace(",", ".")) || 0;
      else if (!(v instanceof Date)) v = v == null ? "" : typeof v === "string" ? v.trim() : v;
      if (ajustes[col.nome] && v !== "") v = ajustes[col.nome](v);
      return v;
    }));
    // Linhas de total no fim
    while (linhas.length && /^total/i.test(String(linhas[linhas.length - 1].find((v) => typeof v === "string" && v) || ""))) linhas.pop();
    // Colunas derivadas
    const idx = {};
    cols.forEach((c, i) => (idx[c.nome] = i));
    for (const d of V.derivadas || []) {
      if (idx[d.de] == null) continue;
      const i0 = idx[d.de];
      linhas.forEach((l) => l.push(d.fnLinha ? d.fnLinha(l, idx) : d.fn(l[i0])));
      cols.push({ nome: d.nome, tipo: "t", ordem: d.ordem ? (l) => d.ordem(l[i0]) : null });
      idx[d.nome] = cols.length - 1;
    }
    // Mesma palavra com caixa diferente ("Yuri" × "YURI") vira a grafia mais comum.
    for (const nome of V.unificaCaixa || []) {
      const i = idx[nome];
      if (i == null) continue;
      const cont = {};
      for (const l of linhas) { const k = norm(l[i]); cont[k] = cont[k] || {}; cont[k][l[i]] = (cont[k][l[i]] || 0) + 1; }
      const mapa = {};
      for (const [k, g] of Object.entries(cont)) mapa[k] = Object.keys(g).sort((a, b) => g[b] - g[a])[0];
      for (const l of linhas) l[i] = mapa[norm(l[i])];
    }
    cols.forEach((c, i) => {
      let mx = 0;
      for (const l of linhas) { const t = l[i] instanceof Date ? 10 : String(l[i]).length; if (t > mx) mx = t; }
      c.curta = c.tipo === "d" || mx <= 14;
      c.longa = !c.curta && c.tipo !== "n" && mx > 30;
      const s = new Set();
      for (const l of linhas) { s.add(l[i] instanceof Date ? +l[i] : l[i]); if (s.size > 400) break; }
      c.distintos = s.size;
    });
    return { folha: nomeFolha, folhas: wb.SheetNames, colunas: cols, linhas, idx };
  }

  const fmtCel = (v, t) => (v instanceof Date ? v.toLocaleDateString("pt-BR") : t === "n" ? fmtNum.format(v) : v);
  const txtCel = (v) => (v === "" || v == null ? "(vazio)" : v instanceof Date ? v.toLocaleDateString("pt-BR") : String(v));

  async function carregaBuffer(id, buffer, origem) {
    const e = EST[id];
    try {
      e.buffer = buffer;
      e.base = lerTabela(buffer, null, VISOES[id]);
      e.origem = origem;
      prepara(id);
    } catch (err) {
      aviso("Erro ao ler a planilha de " + VISOES[id].nome + ": " + (err.message || err), true);
    }
  }
  async function carregaItem(id, item) {
    try {
      $("[data-fonte]", secao(id)).textContent = "Lendo " + item.nome + "…";
      const buf = await pasta.lerConteudo(item);
      await carregaBuffer(id, buf, { tipo: "pasta", nome: item.nome, modificado: item.modificado });
    } catch (err) { aviso("Erro ao ler “" + item.nome + "”: " + (err.message || err), true); }
  }

  // ---------- Preparar a visão depois de ler ----------
  function prepara(id) {
    const V = VISOES[id], e = EST[id], b = e.base, sec = secao(id);
    e.filtros = {}; e.filtroGrupo = null; e.busca = ""; e.ordem = null;
    $("[data-busca]", sec).value = "";
    const I = (n) => (b.idx[n] == null ? -1 : b.idx[n]);

    // Agrupar por
    let grupos = (V.grupos || []).map(I).filter((i) => i >= 0);
    if (!grupos.length) grupos = b.colunas.map((c, i) => i).filter((i) => b.colunas[i].tipo !== "n" && b.colunas[i].distintos >= 2 && b.colunas[i].distintos <= 400);
    e.grupo = String(grupos[0] ?? "");
    $("[data-grupo]", sec).innerHTML = grupos.map((i) => `<option value="${i}">${esc(b.colunas[i].nome)}</option>`).join("");
    // Somar
    const nums = b.colunas.map((c, i) => i).filter((i) => b.colunas[i].tipo === "n");
    const sp = V.somaPadrao === "cont" ? "cont" : I(V.somaPadrao);
    e.soma = sp === "cont" ? "cont" : String(sp >= 0 ? sp : nums[0] ?? "cont");
    const somaSel = $("[data-soma]", sec);
    if (somaSel) {
      somaSel.innerHTML = `<option value="cont">Quantidade de linhas</option>` + nums.map((i) => `<option value="${i}">${esc(b.colunas[i].nome)}</option>`).join("");
      somaSel.value = e.soma;
    }
    // Colunas visíveis
    const pref = (V.colunas || []).map(I).filter((i) => i >= 0);
    e.colsVisiveis = pref.length ? pref : b.colunas.map((c, i) => i);
    const boxCols = $("[data-colunas] .multi-painel", sec);
    if (boxCols) boxCols.innerHTML = b.colunas.map((c, i) => `<label class="multi-op"><input type="checkbox" data-col value="${i}"${e.colsVisiveis.includes(i) ? " checked" : ""}> ${esc(c.nome)}</label>`).join("");
    // Versão (CAOP)
    if (V.especial === "caop") {
      const iv = I("Versão");
      const versoes = iv >= 0 ? [...new Set(b.linhas.map((l) => l[iv]))].filter(Boolean).sort((x, y) => ordemVersao(y) - ordemVersao(x)) : [];
      e.versoes = versoes;
      e.versao = versoes[0] || "";
    }
    // Folhas
    const fs = $("[data-folha]", sec);
    fs.innerHTML = b.folhas.map((n, i) => `<option value="${i}"${n === b.folha ? " selected" : ""}>${esc(n)}</option>`).join("");
    fs.hidden = b.folhas.length < 2;
    const quando = e.origem.modificado ? " · atualizada em " + e.origem.modificado.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "";
    $("[data-fonte]", sec).textContent = (e.origem.tipo === "pasta" ? "Pasta › " : e.origem.tipo === "embutido" ? "Cópia embutida › " : "Arquivo › ") + e.origem.nome + " (aba " + b.folha + ")" + quando + " · " + fmtInt.format(b.linhas.length) + " linhas";
    $("[data-vazio]", sec).hidden = true;
    $("[data-conteudo]", sec).hidden = false;
    montaFiltros(id);
    if (visaoAtiva() === id) render(id);
  }

  function montaFiltros(id) {
    const V = VISOES[id], e = EST[id], b = e.base, sec = secao(id);
    let html = "";
    if (V.especial === "caop" && e.versoes && e.versoes.length) {
      html += `<label>Versão do orçado<select data-versao>${e.versoes.map((v) => `<option${v === e.versao ? " selected" : ""}>${esc(v)}</option>`).join("")}</select></label>`;
    }
    for (const nome of V.filtros || []) {
      const i = b.idx[nome];
      if (i == null) continue;
      const col = b.colunas[i];
      const vals = [...new Set(b.linhas.map((l) => txtCel(l[i])))].sort((x, y) => x.localeCompare(y, "pt-BR", { numeric: true }));
      const marc = e.filtros[i] || [];
      html += `<div class="lbl-multi">${esc(nome)}<div class="multi" data-vf-box="${i}"><button type="button" class="multi-btn">Todos</button><div class="multi-painel" hidden>
        <label class="multi-op multi-todos"><input type="checkbox" data-vf-todos="${i}"${marc.length ? "" : " checked"}> Todos</label>
        ${vals.map((v) => `<label class="multi-op"><input type="checkbox" data-vf="${i}" value="${esc(v)}"${marc.includes(v) ? " checked" : ""}> ${esc(v)}</label>`).join("")}
      </div></div></div>`;
      void col;
    }
    html += `<button type="button" class="btn-limpar" data-limpar>Limpar</button>`;
    if (V.nota) html += `<span class="nota filtros-nota">${esc(V.nota)}</span>`;
    $("[data-filtros]", sec).innerHTML = html;
    for (const [c, m] of Object.entries(e.filtros)) rotuloMulti(sec, c, m);
  }

  // ---------- Filtragem ----------
  function filtradas(id, semGrupo) {
    const e = EST[id], b = e.base, V = VISOES[id];
    const busca = norm(e.busca);
    const g = e.grupo === "" ? -1 : +e.grupo;
    const iv = V.especial === "caop" ? b.idx["Versão"] : null;
    const filtros = Object.entries(e.filtros).filter(([, v]) => v && v.length).map(([c, v]) => [+c, new Set(v)]);
    return b.linhas.filter((l) => {
      if (iv != null && e.versao && l[iv] !== e.versao) return false;
      for (const [c, s] of filtros) if (!s.has(txtCel(l[c]))) return false;
      if (!semGrupo && e.filtroGrupo != null && g >= 0 && txtCel(l[g]) !== e.filtroGrupo) return false;
      if (busca && !norm(l.map((v) => (v instanceof Date ? v.toLocaleDateString("pt-BR") : v)).join(" ")).includes(busca)) return false;
      return true;
    });
  }

  // ---------- Render ----------
  function render(id) {
    const e = EST[id];
    if (!e.base) return;
    if (VISOES[id].especial === "caop") { renderCaop(id); return; }
    renderKpis(id);
    if (VISOES[id].listasSaldo) renderListasSaldo(id);
    renderGrafico(id);
    renderTabela(id);
  }

  function renderListasSaldo(id) {
    const V = VISOES[id], e = EST[id], b = e.base, sec = secao(id), cfg = V.listasSaldo;
    const I = (n) => (b.idx[n] == null ? -1 : b.idx[n]);
    let op = cfg.opcoes.find((o) => o.id === e.saldoBase) || cfg.opcoes[0];
    if (op.col && I(op.col) < 0) op = cfg.opcoes[0];
    $("[data-saldo-base]", sec).value = op.id;
    const val = op.fn ? (l) => op.fn(l, I) : (l) => l[I(op.col)] || 0;
    const L = filtradas(id).map((l) => ({ l, v: val(l) }));
    const pos = L.filter((x) => x.v > 0.5).sort((a, b) => b.v - a.v);
    const neg = L.filter((x) => x.v < -0.5).sort((a, b) => a.v - b.v);
    const zero = L.length - pos.length - neg.length;
    const cols = cfg.mostrar.map(I);
    const [iN, iD, iR, iS, iE] = cols;
    const item = (x) => {
      const l = x.l;
      const tip = `<b>${esc(l[iD])}</b><br>Elemento PEP: ${esc(l[iE])}<br>Orçamento: ${fmtBRL.format(l[I("Orçamento")] || 0)}<br>Total-JCPR: ${fmtBRL.format(l[I("Total-JCPR")] || 0)}<br>Saldo: ${fmtBRL.format(x.v)}`;
      return `<div class="item-saldo" data-tip="${esc(tip)}">
        <div class="is-txt"><b>${esc(l[iN])}</b> · ${esc(l[iD])}<div class="is-sub">${esc(l[iR])} · ${esc(l[iS])} · ${esc(l[iE])}</div></div>
        <div class="is-val num${x.v < 0 ? " neg-txt" : ""}" title="${esc(fmtBRL.format(x.v))}">${fmtMi(x.v)}</div></div>`;
    };
    const resumo = (X) => fmtInt.format(X.length) + " elemento(s) · " + fmtMi(X.reduce((s, x) => s + x.v, 0));
    $("[data-pos-resumo]", sec).textContent = resumo(pos);
    $("[data-neg-resumo]", sec).textContent = resumo(neg);
    $("[data-pos]", sec).innerHTML = pos.map(item).join("") || `<p class="nota">Nenhum elemento com saldo positivo.</p>`;
    $("[data-neg]", sec).innerHTML = neg.map(item).join("") || `<p class="nota">Nenhum elemento com saldo negativo.</p>`;
    $("[data-saldo-nota]", sec).textContent = (op.fn ? "Saldo = Orçamento − Total-JCPR, por elemento PEP. Negativo = gasto (realizado + compromisso) acima do orçamento. " : "Saldo = coluna " + op.col + " da planilha. ") +
      (zero ? fmtInt.format(zero) + " elemento(s) com saldo zero ficam fora das listas. " : "") + "As listas respeitam os filtros e a busca.";
  }

  function renderKpis(id) {
    const V = VISOES[id], e = EST[id], b = e.base;
    const L = filtradas(id);
    const I = (n) => (b.idx[n] == null ? -1 : b.idx[n]);
    const k = [];
    for (const d of V.kpis || []) {
      if (d.conta) k.push([d.rot, fmtInt.format(L.length), e.filtroGrupo != null || e.busca || Object.values(e.filtros).some((x) => x.length) ? "de " + fmtInt.format(b.linhas.length) + " no total" : "na planilha", false, ""]);
      else if (d.soma && I(d.soma) >= 0) {
        const i = I(d.soma), s = L.reduce((t, l) => t + (l[i] || 0), 0);
        k.push([d.rot, fmtMi(s), fmtBRL.format(s), false, fmtBRL.format(s)]);
      } else if (d.distintos && I(d.distintos) >= 0) {
        const i = I(d.distintos);
        k.push([d.rot, fmtInt.format(new Set(L.map((l) => l[i]).filter((v) => v !== "")).size), "distintos", false, ""]);
      } else if (d.contaSe && I(d.contaSe[0]) >= 0) {
        const i = I(d.contaSe[0]), n = L.filter((l) => l[i] === d.contaSe[1]).length;
        k.push([d.rot, fmtInt.format(n), L.length ? fmtPct.format(n / L.length) + " dos elementos" : "", d.alerta && n > 0, ""]);
      }
    }
    $("[data-kpis]", secao(id)).innerHTML = k.map(([r, v, s, al, t]) =>
      `<div class="kpi${al ? " alerta" : ""}"><div class="kpi-rotulo">${esc(r)}</div><div class="kpi-valor"${t ? ` title="${esc(t)}"` : ""}>${esc(v)}</div><div class="kpi-sub">${esc(s)}</div></div>`).join("");
  }

  function agrupa(id, L, g, valor) {
    const tot = {};
    for (const l of L) { const k = txtCel(l[g]); tot[k] = (tot[k] || 0) + valor(l); }
    return tot;
  }
  function top15(tot, ordem) {
    let lista = Object.entries(tot);
    lista.sort(ordem || ((x, y) => Math.abs(y[1]) - Math.abs(x[1])));
    if (lista.length > 15) {
      const resto = lista.slice(15).reduce((s, x) => s + x[1], 0);
      lista = lista.slice(0, 15).concat([["Outros (" + (lista.length - 15) + ")", resto]]);
    }
    return lista;
  }

  function renderGrafico(id) {
    const e = EST[id], b = e.base, sec = secao(id);
    const g = e.grupo === "" ? -1 : +e.grupo;
    if (g < 0) { $("[data-grafico]", sec).innerHTML = `<p class="nota">Sem colunas para agrupar.</p>`; return; }
    const L = filtradas(id, true);
    const sIdx = e.soma === "cont" ? -1 : +e.soma;
    const tot = agrupa(id, L, g, (l) => (sIdx < 0 ? 1 : l[sIdx] || 0));
    const col = b.colunas[g];
    // Nível e meses ficam em ordem natural; o resto pelo tamanho
    const natural = /^n[ií]vel$/i.test(col.nome) || col.ordem;
    const lista = top15(tot, natural ? (x, y) => String(x[0]).localeCompare(String(y[0]), "pt-BR", { numeric: true }) : null);
    if (col.ordem) lista.sort((x, y) => chaveMesTxt(x[0]) - chaveMesTxt(y[0]));
    const max = Math.max(...lista.map((x) => Math.abs(x[1])), 1);
    const fmt = (v) => (sIdx < 0 ? fmtInt.format(v) : fmtMi(v));
    const nomeSoma = sIdx < 0 ? "Linhas" : b.colunas[sIdx].nome;
    $("[data-grafico]", sec).innerHTML = `<div class="barras">` + lista.map(([k, v]) => {
      const outros = /^Outros \(\d+\)$/.test(k);
      const tip = `<b>${esc(k)}</b><br>${esc(nomeSoma)}: ${esc(sIdx < 0 ? fmtInt.format(v) : fmtBRL.format(v))}`;
      return `<div class="barra-linha${outros ? "" : " clicavel"}${e.filtroGrupo === k ? " sel" : ""}"${outros ? "" : ` data-grupo-valor="${esc(k)}"`}>
        <div class="barra-rotulo" title="${esc(k)}">${esc(k)}</div>
        <div><div class="barra-trilho" style="width:${(Math.abs(v) / max) * 100}%"><div class="seg" style="flex:1 0 0;background:${v < 0 ? "var(--laranja)" : "var(--azul-mar)"}" data-tip="${esc(tip)}"></div></div></div>
        <div class="barra-valor num${v < 0 ? " neg-txt" : ""}">${fmt(v)}</div></div>`;
    }).join("") + `</div>`;
  }
  const chaveMesTxt = (t) => { const m = String(t).match(/^([a-z]{3})\/(\d{4})$/); return m ? +m[2] * 100 + MESES.indexOf(m[1]) + 1 : 999999; };

  function celHtml(id, l, i, col) {
    const V = VISOES[id];
    const v = l[i];
    if (col.tipo === "n") return `<td class="num${v < 0 ? " neg-txt" : ""}">${fmtNum.format(v)}</td>`;
    let txt = esc(fmtCel(v, col.tipo));
    if (/^(falso|sim)$/i.test(String(v)) && /check|diverg/i.test(col.nome)) txt = `<span class="selo nao">${txt}</span>`;
    else if (/^verdadeiro$/i.test(String(v)) && /check/i.test(col.nome)) txt = `<span class="selo sim">${txt}</span>`;
    else if (col.nome === "Status Geral") txt = `<span class="selo ${/liberado/i.test(v) ? "sim" : /bloque/i.test(v) ? "nao" : "andamento"}">${txt}</span>`;
    if (col.curta) return `<td class="nw">${txt}</td>`;
    if (col.longa && !(V.recuo && col.nome === V.recuoCol)) return `<td class="longa">${txt}</td>`;
    if (V.recuo && col.nome === V.recuoCol) {
      const n = +l[EST[id].base.idx[V.recuo]] || 1;
      return `<td><span style="padding-left:${(n - 1) * 14}px" class="${n === 1 ? "pep-n1" : ""}">${txt}</span></td>`;
    }
    return `<td>${txt}</td>`;
  }

  function ordena(id, L) {
    const e = EST[id], b = e.base;
    if (!e.ordem) return L;
    const c = +e.ordem.col, dir = e.ordem.dir, col = b.colunas[c];
    return L.slice().sort((x, y) => {
      const p = x[c], q = y[c];
      if (col.tipo === "n") return ((p || 0) - (q || 0)) * dir;
      if (p instanceof Date || q instanceof Date) return ((+p || 0) - (+q || 0)) * dir;
      return String(p).localeCompare(String(q), "pt-BR", { numeric: true }) * dir;
    });
  }

  function renderTabela(id) {
    const e = EST[id], b = e.base, sec = secao(id);
    if (VISOES[id].especial === "caop") { renderCaop(id); return; }
    const cols = e.colsVisiveis.filter((i) => b.colunas[i]);
    const L = ordena(id, filtradas(id));
    $("[data-qtd]", sec).textContent = fmtInt.format(L.length) + " linha(s)";
    filtroAtivo(id);
    $("thead", sec).innerHTML = "<tr>" + cols.map((i) => {
      const c = b.colunas[i];
      const seta = e.ordem && +e.ordem.col === i ? ` <span class="seta">${e.ordem.dir > 0 ? "▲" : "▼"}</span>` : "";
      return `<th data-ordem="${i}" class="${c.tipo === "n" ? "num" : ""}">${esc(c.nome)}${seta}</th>`;
    }).join("") + "</tr>";
    $("tbody", sec).innerHTML = L.slice(0, MAX_LINHAS).map((l) => "<tr>" + cols.map((i) => celHtml(id, l, i, b.colunas[i])).join("") + "</tr>").join("");
    $("tfoot", sec).innerHTML = "<tr>" + cols.map((i, k) => {
      const c = b.colunas[i];
      if (c.tipo === "n") return `<td class="num">${fmtNum.format(L.reduce((s, l) => s + (l[i] || 0), 0))}</td>`;
      return k === 0 ? "<td>Total</td>" : "<td></td>";
    }).join("") + "</tr>";
    $("[data-nota-tabela]", sec).textContent = (L.length > MAX_LINHAS
      ? "Mostrando as primeiras " + fmtInt.format(MAX_LINHAS) + " linhas; os totais consideram todas as " + fmtInt.format(L.length) + ". "
      : "") + "Clique no título de uma coluna para ordenar. Em “Colunas” você escolhe o que aparece; o CSV leva todas.";
  }

  function filtroAtivo(id) {
    const e = EST[id], b = e.base, sec = secao(id);
    const fa = $("[data-filtro-ativo]", sec);
    if (e.filtroGrupo != null && e.grupo !== "") {
      fa.hidden = false;
      fa.innerHTML = `${esc(b.colunas[+e.grupo].nome)}: <b>${esc(e.filtroGrupo)}</b> <button type="button" data-limpa-grupo title="Tirar filtro">✕</button>`;
    } else fa.hidden = true;
  }

  // ---------- Visão CAPEX: Orçado × Realizado (CAOP) ----------
  function renderCaop(id) {
    const e = EST[id], b = e.base, sec = secao(id);
    const I = (n) => (b.idx[n] == null ? -1 : b.idx[n]);
    const iO = I("Orçado (R$)"), iR = I("Realizado (R$)"), iM = I("Mês/Ano"), iP = I("Projeto com Descrição") >= 0 ? I("Projeto com Descrição") : I("Projeto");
    if (iO < 0 || iR < 0) { $("[data-kpis]", sec).innerHTML = `<p class="nota">A planilha não tem as colunas “Orçado (R$)” e “Realizado (R$)”.</p>`; return; }
    const LG = filtradas(id, true);
    const L = filtradas(id);
    const so = (X) => X.reduce((t, l) => t + (l[iO] || 0), 0);
    const sr = (X) => X.reduce((t, l) => t + (l[iR] || 0), 0);
    const desvio = (o, r) => (o ? (r - o) / Math.abs(o) : null);

    // KPIs
    const O = so(L), R = sr(L), D = R - O, P = desvio(O, R);
    const meses = [...new Set(L.map((l) => chaveMes(l[iM])))].sort();
    const ultimo = meses[meses.length - 1];
    const Lu = L.filter((l) => chaveMes(l[iM]) === ultimo);
    const Ou = so(Lu), Ru = sr(Lu);
    const kp = [
      ["Orçado " + (meses.length ? Math.floor(meses[0] / 100) : ""), fmtMi(O), "versão " + (e.versao || "—"), "", fmtBRL.format(O)],
      ["Realizado", fmtMi(R), fmtPct.format(O ? R / O : 0) + " do orçado", "", fmtBRL.format(R)],
      ["Realizado − Orçado", (D > 0 ? "+" : "") + fmtMi(D), D > 0 ? "acima do orçado (desfavorável)" : "abaixo do orçado", D > 0 ? "alerta" : "", fmtBRL.format(D)],
      ["Desvio %", P == null ? "—" : (P > 0 ? "+" : "") + fmtPct.format(P), "(realizado − orçado) / |orçado|", P > 0 ? "alerta" : "", ""],
      ["Mês " + rotMes(ultimo), fmtMi(Ru), "realizado · orçado " + fmtMi(Ou), "", fmtBRL.format(Ru)],
    ];
    $("[data-kpis]", sec).innerHTML = kp.map(([r, v, s, c, t]) =>
      `<div class="kpi ${c}"><div class="kpi-rotulo">${esc(r)}</div><div class="kpi-valor${c ? " neg-txt" : ""}"${t ? ` title="${esc(t)}"` : ""}>${esc(v)}</div><div class="kpi-sub">${esc(s)}</div></div>`).join("");

    // Gráfico mensal (colunas lado a lado)
    const pm = {};
    for (const l of L) { const k = chaveMes(l[iM]); pm[k] = pm[k] || [0, 0]; pm[k][0] += l[iO] || 0; pm[k][1] += l[iR] || 0; }
    const ks = Object.keys(pm).map(Number).sort();
    const maxM = Math.max(...ks.flatMap((k) => pm[k].map(Math.abs)), 1);
    $("[data-nota-mes]", sec).textContent = "Versão do orçado: " + (e.versao || "—") + ". Barras: orçado (claro) e realizado (escuro). Realizado acima do orçado aparece em laranja.";
    $("[data-grafico-mes]", sec).innerHTML = `<div class="legenda"><span><i style="background:var(--graf-anterior)"></i>Orçado</span><span><i style="background:var(--marinho)"></i>Realizado</span><span><i style="background:var(--laranja)"></i>Realizado acima do orçado</span></div>
      <div class="colunas-mes">` + ks.map((k) => {
        const [o, r] = pm[k];
        const acima = r > o + 0.5;
        const tip = `<b>${rotMes(k)}</b><br>Orçado: ${fmtBRL.format(o)}<br>Realizado: ${fmtBRL.format(r)}<br>Diferença: ${fmtBRL.format(r - o)}${o ? " (" + fmtPct.format(desvio(o, r)) + ")" : ""}`;
        return `<div class="col-mes" data-tip="${esc(tip)}">
          <div class="col-val num">${fmtMi(r, true)}</div>
          <div class="col-barras">
            <div class="col-b" style="height:${(Math.max(o, 0) / maxM) * 100}%;background:var(--graf-anterior)"></div>
            <div class="col-b" style="height:${(Math.max(r, 0) / maxM) * 100}%;background:${acima ? "var(--laranja)" : "var(--marinho)"}"></div>
          </div>
          <div class="col-rot">${rotMes(k)}</div></div>`;
      }).join("") + `</div>`;

    // Por grupo. Agrupando por projeto: uma barra por projeto (realizado empilhado por
    // superintendência) com um traço no orçado.
    const g = e.grupo === "" ? -1 : +e.grupo;
    if (g >= 0) {
      const iSup = I("Superintendência");
      const porSup = iSup >= 0 && g !== iSup && b.colunas[g].nome === "Projeto com Descrição";
      const tg = {};
      for (const l of LG) {
        const k = txtCel(l[g]);
        const x = (tg[k] = tg[k] || { o: 0, r: 0, s: {} });
        x.o += l[iO] || 0; x.r += l[iR] || 0;
        if (porSup) { const sv = txtCel(l[iSup]) || "(sem sup.)"; const y = (x.s[sv] = x.s[sv] || [0, 0]); y[0] += l[iO] || 0; y[1] += l[iR] || 0; }
      }
      let lista = Object.entries(tg).sort((x, y) => Math.max(y[1].o, y[1].r) - Math.max(x[1].o, x[1].r));
      if (lista.length > 15) {
        const resto = { o: 0, r: 0, s: {} };
        for (const [, x] of lista.slice(15)) {
          resto.o += x.o; resto.r += x.r;
          for (const [sv, [o, r]] of Object.entries(x.s)) { const y = (resto.s[sv] = resto.s[sv] || [0, 0]); y[0] += o; y[1] += r; }
        }
        lista = lista.slice(0, 15).concat([["Outros (" + (lista.length - 15) + ")", resto]]);
      }
      const ordSup = (sv) => (sv === "Leste" ? 0 : sv === "Interior" ? 1 : 2);
      const corSup = (sv) => (sv === "Leste" ? "var(--serie-leste)" : sv === "Interior" ? "var(--serie-interior)" : "var(--azul-claro)");
      const supsPresentes = porSup ? [...new Set(lista.flatMap(([, x]) => Object.keys(x.s)))].sort((x, y) => ordSup(x) - ordSup(y) || x.localeCompare(y, "pt-BR")) : [];
      const max = Math.max(...lista.flatMap(([, x]) => [Math.abs(x.o), Math.abs(x.r)]), 1);
      const legenda = porSup
        ? supsPresentes.map((sv) => `<span><i style="background:${corSup(sv)}"></i>Realizado ${esc(sv)}</span>`).join("") + `<span><i class="leg-traco"></i>Orçado</span>`
        : `<span><i style="background:var(--graf-anterior)"></i>Orçado</span><span><i style="background:var(--marinho)"></i>Realizado</span><span><i style="background:var(--laranja)"></i>Realizado acima do orçado</span>`;
      $("[data-grafico]", sec).innerHTML = `<div class="legenda">${legenda}</div><div class="barras${porSup ? " barras-proj" : ""}">` +
        lista.map(([k, x]) => {
          const { o, r } = x;
          const outros = /^Outros \(\d+\)$/.test(k);
          const p = desvio(o, r);
          const partes = Object.entries(x.s).sort((u, v) => ordSup(u[0]) - ordSup(v[0]));
          const tip = `<b>${esc(k)}</b><br>Orçado: ${fmtBRL.format(o)}<br>Realizado: ${fmtBRL.format(r)}<br>Desvio: ${p == null ? "—" : fmtPct.format(p)}` +
            (porSup ? partes.map(([sv, [so2, sr2]]) => `<br>${esc(sv)}: realizado ${fmtBRL.format(sr2)} · orçado ${fmtBRL.format(so2)}`).join("") : "");
          const corpo = porSup
            ? `<div class="barra-empilhada"><div class="barra-trilho" style="width:${(Math.max(r, 0) / max) * 100}%">` +
                partes.filter(([, [, rr]]) => rr > 0).map(([sv, [, rr]]) => `<div class="seg" style="flex:${rr} 0 0;background:${corSup(sv)}"></div>`).join("") +
                `</div><div class="marca-orc" style="left:${(Math.max(o, 0) / max) * 100}%"></div></div>`
            : `<div class="duplas"><div class="barra-trilho" style="width:${(Math.max(o, 0) / max) * 100}%"><div class="seg" style="flex:1 0 0;background:var(--graf-anterior)"></div></div>
              <div class="barra-trilho" style="width:${(Math.max(r, 0) / max) * 100}%"><div class="seg" style="flex:1 0 0;background:${r > o + 0.5 ? "var(--laranja)" : "var(--marinho)"}"></div></div></div>`;
          return `<div class="barra-linha dupla${outros ? "" : " clicavel"}${e.filtroGrupo === k ? " sel" : ""}"${outros ? "" : ` data-grupo-valor="${esc(k)}"`} data-tip="${esc(tip)}">
            <div class="barra-rotulo" title="${esc(k)}">${esc(k)}</div>${corpo}
            <div class="barra-valor num">${fmtMi(r)}<div class="sub-val${p > 0 ? " neg-txt" : ""}">${p == null ? "—" : (p > 0 ? "+" : "") + fmtPct.format(p)}</div></div></div>`;
        }).join("") + `</div>`;
      const nota = $("[data-nota-grafico]", sec);
      if (nota) nota.textContent = porSup
        ? "Uma barra por projeto: o realizado empilhado por superintendência e o traço no orçado. Percentual em laranja = realizado acima do orçado. Segue o filtro de Superintendência. Mostra os 15 maiores; o resto entra em “Outros”. Clique numa barra para filtrar a tabela."
        : "Clique numa barra para filtrar a tabela. Mostra os 15 maiores; o resto entra em “Outros”.";
    }

    // Tabela por projeto (uma linha por descrição do projeto, somando todas as unidades)
    const iT = I("Tipo de Projeto"), iS = I("Superintendência"), iRp = I("Responsabilidade PEP");
    const pp = {};
    for (const l of L) {
      const k = String(l[iP]);
      if (!pp[k]) pp[k] = { proj: l[iP], sups: new Set(), tipos: new Set(), resps: new Set(), o: 0, r: 0 };
      if (iS >= 0 && l[iS]) pp[k].sups.add(l[iS]);
      if (iT >= 0 && l[iT]) pp[k].tipos.add(l[iT]);
      if (iRp >= 0 && l[iRp]) pp[k].resps.add(l[iRp]);
      pp[k].o += l[iO] || 0; pp[k].r += l[iR] || 0;
    }
    const junta = (st) => [...st].sort((a, b) => String(a).localeCompare(String(b), "pt-BR")).join(" / ");
    for (const x of Object.values(pp)) { x.sup = junta(x.sups); x.tipo = junta(x.tipos); x.resp = junta(x.resps); }
    let linhas = Object.values(pp).map((x) => Object.assign(x, { d: x.r - x.o, p: desvio(x.o, x.r) }));
    const ord = e.ordem || { col: "absd", dir: -1 };
    const val = (x) => (ord.col === "absd" ? Math.abs(x.d) : x[ord.col]);
    linhas.sort((x, y) => { const p = val(x), q = val(y); return (typeof p === "number" ? (p ?? -1e18) - (q ?? -1e18) : String(p).localeCompare(String(q), "pt-BR", { numeric: true })) * ord.dir; });
    filtroAtivo(id);
    $("[data-qtd]", sec).textContent = fmtInt.format(linhas.length) + " projeto(s)";
    const cab = [["sup", "Sup.", ""], ["proj", "Projeto", ""], ["tipo", "Tipo de projeto", ""], ["resp", "Resp. PEP", ""], ["o", "Orçado", "num"], ["r", "Realizado", "num"], ["d", "Realizado − Orçado", "num"], ["p", "Desvio %", "num"]];
    $("thead", sec).innerHTML = "<tr>" + cab.map(([k, n, c]) => `<th data-ordem="${k}" class="${c}">${esc(n)}${ord.col === k ? ` <span class="seta">${ord.dir > 0 ? "▲" : "▼"}</span>` : ""}</th>`).join("") + "</tr>";
    $("tbody", sec).innerHTML = linhas.slice(0, MAX_LINHAS).map((x) => `<tr>
      <td>${esc(x.sup)}</td><td>${esc(x.proj)}</td><td>${esc(x.tipo)}</td><td>${esc(x.resp)}</td>
      <td class="num">${fmtInt.format(x.o)}</td><td class="num">${fmtInt.format(x.r)}</td>
      <td class="num${x.d > 0.5 ? " neg-txt" : ""}">${(x.d > 0.5 ? "+" : "") + fmtInt.format(x.d)}</td>
      <td class="num${x.p > 0 ? " neg-txt" : ""}">${x.p == null ? "—" : (x.p > 0 ? "+" : "") + fmtPct.format(x.p)}</td></tr>`).join("");
    const TO = linhas.reduce((s, x) => s + x.o, 0), TR = linhas.reduce((s, x) => s + x.r, 0), TP = desvio(TO, TR);
    $("tfoot", sec).innerHTML = `<tr><td>Total</td><td></td><td></td><td></td><td class="num">${fmtInt.format(TO)}</td><td class="num">${fmtInt.format(TR)}</td><td class="num">${fmtInt.format(TR - TO)}</td><td class="num">${TP == null ? "—" : fmtPct.format(TP)}</td></tr>`;
    $("[data-nota-tabela]", sec).textContent = (linhas.length > MAX_LINHAS ? "Mostrando os " + MAX_LINHAS + " primeiros; o total considera todos. " : "") +
      "Uma linha por projeto, somando todas as unidades. Ordenado pela maior diferença (para mais ou para menos). Realizado acima do orçado é desfavorável e aparece em laranja. Projeto sem orçado não tem desvio %.";
    e.caopLinhas = linhas;
  }

  // ---------- CSV ----------
  function exportaCsv(id) {
    const e = EST[id], b = e.base;
    if (!b) return;
    const q = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    const n = (v) => (typeof v === "number" ? String(Math.round(v * 100) / 100).replace(".", ",") : q(v));
    let linhas;
    if (VISOES[id].especial === "caop") {
      linhas = [["Superintendência", "Projeto", "Tipo de projeto", "Resp. PEP", "Orçado", "Realizado", "Realizado - Orçado", "Desvio %"].map(q).join(";")]
        .concat((e.caopLinhas || []).map((x) => [q(x.sup), q(x.proj), q(x.tipo), q(x.resp), n(x.o), n(x.r), n(x.d), x.p == null ? "" : n(x.p)].join(";")));
    } else {
      linhas = [b.colunas.map((c) => q(c.nome)).join(";")].concat(ordena(id, filtradas(id)).map((l) => l.map((v) => (v instanceof Date ? q(v.toLocaleDateString("pt-BR")) : n(v))).join(";")));
    }
    const blob = new Blob(["\ufeff" + linhas.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = id + "_filtrado.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ---------- Integração com a pasta conectada (chamado por painel.js) ----------
  async function aoConectar(r, pastaConectada) {
    pasta = pastaConectada;
    const planilhas = r.arquivos.filter((x) => /\.(xlsx|xls)$/i.test(x.nome));
    for (const id of Object.keys(VISOES)) {
      const V = VISOES[id], e = EST[id], sec = secao(id);
      e.arquivos = planilhas.filter((x) => V.padrao.test(x.nome.split("/").pop()));
      const sel = $("[data-arquivo]", sec);
      if (!e.arquivos.length) { sel.hidden = true; continue; }
      const padrao = e.arquivos.slice().sort((x, y) => (y.modificado || 0) - (x.modificado || 0))[0];
      sel.innerHTML = e.arquivos.map((x, i) => `<option value="${i}"${x === padrao ? " selected" : ""}>${esc(x.nome)}</option>`).join("");
      sel.hidden = e.arquivos.length < 2;
      await carregaItem(id, padrao);
    }
  }

  // Botão "Abrir planilha" do topo quando a visão ativa não é a de Projetos RF 2027.
  async function abrirArquivo(f) {
    const id = visaoAtiva();
    if (!id) return false;
    await carregaBuffer(id, await f.arrayBuffer(), { tipo: "arquivo", nome: f.name, modificado: new Date(f.lastModified) });
    return true;
  }

  // ---------- Início ----------
  montaMenu();
  mostra((location.hash || "").slice(1) || localStorage.getItem(ESCOPO + "__aba") || "capex");
  window.addEventListener("hashchange", () => mostra(location.hash.slice(1)));

  // Cópia gerada pelo "Gerar HTML": as planilhas vêm dentro do arquivo.
  if (window.CapexPacote) {
    for (const id of Object.keys(VISOES)) {
      const b = window.CapexPacote.base(id);
      if (b) carregaBuffer(id, b.buffer, b.origem);
    }
  }

  window.AbasPainel = { aoConectar, abrirArquivo, carregaBuffer, ativa: () => (visaoAtiva() ? visaoAtiva() : "capex"), mostra, EST, lerTabela, VISOES };
})();
