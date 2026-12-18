/* Painel CAPEX · Leste e Interior — lê a planilha de CAPEX da pasta conectada (OneDrive). */
(function () {
  "use strict";

  const VERSAO = "v14";
  const ESCOPO = "capex_pred";
  const ARQ_ACOMP = "capex2027_acompanhamento.json";
  const LIMITE_ATENCAO = 1e6;
  const PASTA_ALVO = "Planejamento Leste - 2027"; // pasta onde o acompanhamento deve ser gravado

  // ---------- Utilidades ----------
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  const fmtBRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  const fmtNum = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
  const fmtPct = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
  function fmtMi(v) {
    const a = Math.abs(v);
    if (a >= 1e6) return "R$ " + (v / 1e6).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " mi";
    if (a >= 1e3) return "R$ " + (v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 0 }) + " mil";
    return fmtBRL.format(v);
  }
  const pct = (a, b) => (b ? fmtPct.format(a / b) : "—");
  const soma = (arr, f) => arr.reduce((s, x) => s + (f(x) || 0), 0);
  function titulo(s) {
    return String(s).toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
  }

  // ---------- Colunas da planilha (casadas pelo nome, sem acento/caixa) ----------
  const COLS = {
    bloco: ["bloco"], empresa: ["empresa"], supGer: ["superintendencia gerencial"], supCons: ["superintendencia consolidada"],
    sup: ["superintendencia"], unidade: ["unidade"], projeto: ["projeto"], sac: ["projeto sac"], desc: ["descricao"],
    tipoProj: ["tipo de projeto"], macro: ["tipo macro"], aegea: ["tipo aegea"], resp: ["responsabilidade pep"],
    grupo: ["grupo classificacao"], focal: ["ponto focal gerencial", "ponto focal"], categoria: ["categoria de projeto"],
    prior: ["prioritario?", "prioritario"], rfTri: ["rf tri", "rf 1 tri", "rf 1º tri"], rfSem: ["rf 1 sem.", "rf 1 sem", "rf 1º sem."],
    contratado: ["contratado"], projEng: ["projeto engenharia"], desap: ["desapropriacao"], lic: ["licencas"], obs: ["observacoes"],
  };
  const PRONTIDAO = [
    ["contratado", "Contratado"], ["projEng", "Projeto de engenharia"], ["desap", "Desapropriação"], ["lic", "Licenças"],
  ];

  // Coluna do RF do ano: aceita "RF 2027", "RF2027", "RF_2027", "RF - 2027", "RF 2027 (R$)", "RF Ano 2027"...
  // Não confunde com "RF Tri" / "RF 1º Sem.".
  const ehParcial = (c) => /\b(tri|trim|sem|semestre|mes)\b/.test(c) || /\d\s*(º|o)?\s*(tri|sem)/.test(c);
  function pontuaAno(c) {
    if (!c || ehParcial(c)) return 0;
    if (/^rf\s*[-_:]?\s*20\d\d$/.test(c)) return 3;
    if (/^rf\b.*\b20\d\d\b/.test(c) || /^rf20\d\d/.test(c)) return 2;
    if (/^rf\s*(ano|anual|total)$/.test(c)) return 1;
    return 0;
  }
  function achaColAno(cab) {
    let melhor = -1, pts = 0;
    cab.forEach((c, i) => { const p = pontuaAno(c); if (p > pts) { pts = p; melhor = i; } });
    return melhor;
  }
  const casa = (c, nomes, re) => nomes.includes(c) || (re ? re.test(c) : false);
  const RE_COL = {
    rfTri: /^rf\b.*\b(1\s*(º|o)?\s*)?(tri|trim|trimestre)\b/,
    rfSem: /^rf\b.*\b1\s*(º|o)?\s*sem/,
  };

  function lerPlanilha(buffer, nomeArquivo) {
    if (!buffer || !buffer.byteLength) {
      throw new Error("O arquivo veio vazio. Se ele está no OneDrive, espere terminar de sincronizar (ou clique com o botão direito › “Sempre manter neste dispositivo”) e recarregue a página.");
    }
    const wb = XLSX.read(buffer, { type: "array" });
    // Procura, em todas as abas, a linha de cabeçalho (até a 30ª) que tem a coluna RF do ano.
    let melhor = null;
    const vistos = [];
    for (const nome of wb.SheetNames) {
      const m = XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, defval: null, raw: true });
      for (let i = 0; i < Math.min(m.length, 30); i++) {
        const cab = (m[i] || []).map(norm);
        const iAno = achaColAno(cab);
        if (iAno < 0) continue;
        const pts = pontuaAno(cab[iAno]) * 10 + ["sup", "desc", "rfTri", "rfSem"].filter((k) => cab.some((c) => casa(c, COLS[k], RE_COL[k]))).length;
        if (!melhor || pts > melhor.pts) melhor = { nome, m, iCab: i, pts };
        break;
      }
      const primeira = m.find((l) => l && l.filter((c) => c != null && c !== "").length >= 3);
      vistos.push("aba “" + nome + "”: " + (primeira ? primeira.filter((c) => c != null && c !== "").slice(0, 12).map((c) => String(c).replace(/\s+/g, " ").trim()).join(" | ") : "(vazia)"));
    }
    if (!melhor) {
      throw new Error("A planilha não tem a coluna “RF <ano>” (ex.: RF 2027). O que o painel encontrou — " + vistos.join(" · ") +
        ". Se o arquivo estava aberto ou sincronizando no OneDrive, feche o Excel, espere sincronizar e recarregue (F5).");
    }
    return converterMatriz(melhor.m, melhor.iCab, nomeArquivo);
  }

  function converterMatriz(m, iCab, nomeArquivo) {
    const cab = (m[iCab] || []).map(norm);
    const idx = {};
    for (const [k, nomes] of Object.entries(COLS)) {
      idx[k] = cab.findIndex((c) => nomes.includes(c));
      if (idx[k] < 0 && RE_COL[k]) idx[k] = cab.findIndex((c) => RE_COL[k].test(c));
    }
    const iAno = achaColAno(cab);
    if (iAno < 0) throw new Error("A planilha não tem a coluna “RF <ano>” (ex.: RF 2027).");
    const anoCab = (cab[iAno].match(/20\d\d/) || [])[0];
    const anoArq = (String(nomeArquivo || "").match(/20\d\d/) || [])[0];
    const ano = anoCab || anoArq || String(new Date().getFullYear() + 1);
    const faltando = ["sup", "desc", "rfTri", "rfSem"].filter((k) => idx[k] < 0);
    const NOME_FALTA = { sup: "Superintendência", desc: "Descrição", rfTri: "RF Tri", rfSem: "RF 1 Sem." };
    if (faltando.length) throw new Error("Colunas não encontradas na planilha: " + faltando.map((k) => NOME_FALTA[k]).join(", ") + ". Cabeçalho lido: " + (m[iCab] || []).filter((c) => c != null && c !== "").join(" | "));

    const v = (l, k) => (idx[k] >= 0 ? l[idx[k]] : null);
    const n = (x) => (typeof x === "number" ? x : x == null || x === "" ? 0 : Number(String(x).replace(/\./g, "").replace(",", ".")) || 0);
    const txt = (x) => (x == null ? "" : String(x).trim());

    const linhas = [];
    for (let i = iCab + 1; i < m.length; i++) {
      const l = m[i];
      if (!l || l.every((c) => c == null || c === "")) continue;
      if (!txt(v(l, "desc")) && !txt(v(l, "sac"))) continue;
      const r = {};
      for (const k of Object.keys(COLS)) r[k] = txt(v(l, k));
      r.rfAno = n(l[iAno]); r.rfTri = n(v(l, "rfTri")); r.rfSem = n(v(l, "rfSem"));
      r.supOriginal = r.sup;
      r.sup = r.sup ? titulo(r.sup) : "(sem superintendência)";
      r.focalOriginal = r.focal;
      r.prior = r.prior || "";
      r.priorFaixa = /^grp/i.test(r.prior) ? "Prioritário (GRP)" : "Não prioritário";
      for (const [k] of PRONTIDAO) r[k] = r[k] || "";
      r.id = r.sac || r.projeto + "|" + r.unidade + "|" + i;
      r.q2 = r.rfSem - r.rfTri;
      r.h2 = r.rfAno - r.rfSem;
      linhas.push(r);
    }
    // Ponto focal: junta variações de caixa ("SIlva" × "Silva") na grafia mais comum.
    const grafias = {};
    for (const r of linhas) {
      const k = norm(r.focal);
      grafias[k] = grafias[k] || {};
      grafias[k][r.focal] = (grafias[k][r.focal] || 0) + 1;
    }
    for (const r of linhas) {
      const g = grafias[norm(r.focal)];
      r.focal = Object.keys(g).sort((a, b) => g[b] - g[a])[0] || "(sem ponto focal)";
    }
    return { ano, linhas };
  }

  // ---------- Estado ----------
  const E = {
    ano: "2027", linhas: [], filtros: {}, busca: "", ordem: { col: "rfAno", dir: -1 },
    aberto: null, acomp: {}, origem: null, arquivos: [], gravavel: false,
  };

  // ---------- Avisos ----------
  let tAviso;
  function aviso(texto, erro) {
    const el = $("#aviso");
    el.textContent = texto;
    el.className = "aviso" + (erro ? " erro" : "");
    el.hidden = false;
    clearTimeout(tAviso);
    tAviso = setTimeout(() => { el.hidden = true; }, erro ? 15000 : 7000);
  }

  // ---------- Pasta conectada ----------
  const pasta = typeof criaPastaConectada === "function"
    ? criaPastaConectada({ escopo: ESCOPO, extensoes: [".xlsx", ".xls", ".json"] })
    : null;
  if (pasta) pasta.aoAvisar = aviso;

  function escolheArquivoPadrao(lista) {
    const cand = lista.filter((a) => /capex/i.test(a.nome));
    const base = cand.length ? cand : lista;
    const doAno = base.filter((a) => /2027/.test(a.nome));
    const pool = doAno.length ? doAno : base;
    return pool.slice().sort((a, b) => (b.modificado || 0) - (a.modificado || 0))[0];
  }

  async function aoConectar(r) {
    // Abas Saldo, Compromisso e Nível de PEP procuram as planilhas delas na mesma pasta.
    if (window.AbasPainel) window.AbasPainel.aoConectar(r, pasta);
    const todas = r.arquivos.filter((a) => /\.xlsx?$/i.test(a.nome));
    // Planilha de projetos RF: tem "capex" no nome e não é a de Orçado × Realizado (CAOP).
    const soCapex = todas.filter((a) => { const n = a.nome.split("/").pop(); return /capex/i.test(n) && !/caop/i.test(n); });
    const planilhas = soCapex.length ? soCapex : todas;
    E.arquivos = planilhas;
    E.gravavel = r.gravavel;
    E.pastaNome = r.pasta;
    // Acompanhamentos gravados antes numa subpasta (ex.: quando a pasta conectada era "2027_CAPEX").
    E.jsonsSub = r.arquivos.filter((a) => a.nome.toLowerCase().endsWith("/" + ARQ_ACOMP));
    $("#btnAlt").hidden = true;
    mostraFaixaPasta(r);
    if (!planilhas.length) {
      aviso("A pasta “" + r.pasta + "” não tem planilhas .xlsx. Confira se escolheu “Planejamento Leste - 2027”.", true);
      return;
    }
    const sel = $("#selArquivo");
    const padrao = escolheArquivoPadrao(planilhas);
    sel.innerHTML = planilhas.map((a, i) => `<option value="${i}"${a === padrao ? " selected" : ""}>${esc(a.nome)}</option>`).join("");
    sel.hidden = planilhas.length < 2;
    await carregaDaPasta(padrao);
    await carregaAcompanhamento();
  }

  async function carregaDaPasta(item) {
    try {
      const buf = await pasta.lerConteudo(item);
      aplicaBase(lerPlanilha(buf, item.nome), {
        tipo: "pasta", nome: item.nome, pasta: E.pastaNome,
        modificado: item.modificado || (item.arquivo && new Date(item.arquivo.lastModified)),
      });
    } catch (e) {
      aviso("Erro ao ler “" + item.nome + "”: " + (e.message || e), true);
    }
  }

  const pastaCerta = () => norm(E.pastaNome) === norm(PASTA_ALVO);

  // Faixa fixa com o passo a passo quando a pasta conectada não é a "Planejamento Leste - 2027".
  let pastaAnterior = null;
  function mostraFaixaPasta(r) {
    const faixa = $("#faixaPasta");
    const errada = !!(pasta && pasta.handleAtual) && !pastaCerta();
    faixa.hidden = !errada;
    if (errada) {
      faixa.querySelectorAll("[data-pasta-atual]").forEach((el) => { el.textContent = r.pasta; });
      faixa.querySelector("[data-repetiu]").hidden = !(r.escolhida && pastaAnterior && norm(pastaAnterior) === norm(r.pasta));
    } else if (r.escolhida && pastaAnterior && norm(pastaAnterior) !== norm(r.pasta)) {
      aviso("Pasta “" + r.pasta + "” conectada. O acompanhamento agora é gravado nela.", false);
    }
    pastaAnterior = r.pasta;
  }

  // Junta dois conjuntos de acompanhamento; em conflito fica o mais recente.
  function juntaAcomp(base, extra) {
    for (const [id, v] of Object.entries(extra || {})) {
      if (!base[id] || String((v && v.atualizado) || "") > String(base[id].atualizado || "")) base[id] = v;
    }
    return base;
  }

  async function carregaAcompanhamento() {
    E.acomp = {};
    E.acompMigrar = {};
    if (pasta && pasta.handleAtual) {
      try { E.acomp = (await pasta.lerJson(ARQ_ACOMP)) || {}; } catch (e) { aviso("Não foi possível ler " + ARQ_ACOMP + ": " + e.message, true); }
      for (const item of E.jsonsSub || []) {
        try {
          const txt = new TextDecoder().decode(await pasta.lerConteudo(item));
          if (txt.trim()) juntaAcomp(E.acompMigrar, JSON.parse(txt));
        } catch (e) { /* arquivo antigo ilegível: ignora */ }
      }
      const novos = Object.keys(E.acompMigrar).filter((id) => !E.acomp[id] || (E.acompMigrar[id].atualizado || "") > (E.acomp[id].atualizado || ""));
      if (novos.length) {
        juntaAcomp(E.acomp, E.acompMigrar);
        aviso(novos.length + " acompanhamento(s) encontrados em " + E.jsonsSub.map((a) => a.nome).join(", ") + ". Eles entram no arquivo da pasta “" + E.pastaNome + "” no próximo salvamento.", false);
      } else E.acompMigrar = {};
    } else {
      try { E.acomp = JSON.parse(localStorage.getItem(ESCOPO + "__acompanhamento") || "{}"); } catch (e) { E.acomp = {}; }
    }
    atualizaStatusGravacao();
    renderTabela();
  }

  function atualizaStatusGravacao() {
    const el = $("#statusGravacao");
    el.classList.toggle("alerta", !!(pasta && pasta.handleAtual) && !pastaCerta());
    if (pasta && pasta.handleAtual) {
      el.textContent = "Acompanhamento gravado em “" + (E.pastaNome || "") + "/" + ARQ_ACOMP + "”" +
        (pastaCerta() ? "" : " · para gravar em “" + PASTA_ALVO + "”, conecte essa pasta");
    }
    else el.textContent = "Acompanhamento salvo só neste navegador (conecte a pasta para compartilhar)";
  }

  // ---------- Carregar base ----------
  function aplicaBase(base, origem) {
    E.ano = base.ano;
    E.linhas = base.linhas;
    E.origem = origem;
    E.filtros = {};
    E.busca = "";
    $("#busca").value = "";
    $("#vazio").hidden = true;
    $("#conteudo").hidden = false;
    const anoTit = $("#anoTitulo");
    if (anoTit) anoTit.textContent = E.ano;
    $$(".ano").forEach((el) => (el.textContent = E.ano));
    if (!window.AbasPainel || window.AbasPainel.ativa() === "capex") document.title = "Painel CAPEX " + E.ano + " · Leste e Interior";
    const quando = origem.modificado ? " · atualizada em " + origem.modificado.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "";
    const onde = origem.tipo === "pasta" ? "Pasta “" + origem.pasta + "” › " : origem.tipo === "embutido" ? "Cópia embutida › " : "Arquivo › ";
    $("#fonte").textContent = onde + origem.nome + quando + " · " + E.linhas.length + " linhas";
    montaFiltros();
    render();
  }

  // ---------- Filtros ----------
  const ROT_FILTRO = { sup: "Todas", bloco: "Todos", macro: "Todos", aegea: "Todos", resp: "Todas", focal: "Todos", priorFaixa: "Todos" };
  function valoresDe(k) {
    return [...new Set(E.linhas.map((r) => r[k] || "(vazio)"))].sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
  }
  function montaFiltros() {
    for (const sel of $$("[data-filtro]")) {
      const k = sel.dataset.filtro;
      const valores = valoresDe(k);
      sel.innerHTML = `<option value="">${ROT_FILTRO[k] || "Todos"}</option>` + valores.map((v) => `<option>${esc(v)}</option>`).join("");
      sel.value = E.filtros[k] || "";
      sel.classList.toggle("ativo", !!E.filtros[k]);
    }
    // Filtros de seleção múltipla (ex.: Bloco): E.filtros[k] é uma lista; vazia = todos.
    for (const box of $$("[data-filtro-multi]")) {
      const k = box.dataset.filtroMulti;
      const marcados = Array.isArray(E.filtros[k]) ? E.filtros[k] : [];
      const valores = valoresDe(k);
      $(".multi-painel", box).innerHTML =
        `<label class="multi-op multi-todos"><input type="checkbox" data-multi-todos="${esc(k)}"${marcados.length ? "" : " checked"}> ${ROT_FILTRO[k] || "Todos"}</label>` +
        valores.map((v) => `<label class="multi-op"><input type="checkbox" data-multi="${esc(k)}" value="${esc(v)}"${marcados.includes(v) ? " checked" : ""}> ${esc(v)}</label>`).join("");
      const btn = $(".multi-btn", box);
      btn.textContent = !marcados.length ? (ROT_FILTRO[k] || "Todos") : marcados.length <= 2 ? marcados.join(", ") : marcados.length + " selecionados";
      btn.title = marcados.length ? marcados.join(", ") : "";
      btn.classList.toggle("ativo", marcados.length > 0);
    }
  }
  function filtradas() {
    const b = norm(E.busca);
    return E.linhas.filter((r) => {
      for (const [k, v] of Object.entries(E.filtros)) {
        if (Array.isArray(v)) { if (v.length && !v.includes(r[k] || "(vazio)")) return false; }
        else if (v && (r[k] || "(vazio)") !== v) return false;
      }
      if (b && !norm([r.projeto, r.sac, r.desc, r.unidade, r.focal, r.obs, r.tipoProj].join(" ")).includes(b)) return false;
      return true;
    });
  }
  function setFiltro(k, v) {
    if (document.querySelector(`[data-filtro-multi="${k}"]`)) {
      const atual = Array.isArray(E.filtros[k]) ? E.filtros[k] : [];
      E.filtros[k] = atual.length === 1 && atual[0] === v ? [] : [v];
    } else E.filtros[k] = E.filtros[k] === v ? "" : v;
    montaFiltros();
    render();
  }

  // ---------- Tooltip ----------
  const tip = $("#tooltip");
  document.addEventListener("mousemove", (ev) => {
    const alvo = ev.target.closest && ev.target.closest("[data-tip]");
    if (!alvo) { tip.hidden = true; return; }
    tip.innerHTML = alvo.dataset.tip;
    tip.hidden = false;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let x = ev.clientX + 14, y = ev.clientY + 14;
    if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
    if (y + h > innerHeight - 8) y = ev.clientY - h - 14;
    tip.style.left = x + "px"; tip.style.top = y + "px";
  });

  // ---------- Render ----------
  function render() {
    const L = filtradas();
    renderKpis(L);
    renderCadencia(L);
    renderAegea(L);
    renderProntidao(L);
    renderFocal(L);
    renderAtencao(L);
    renderTabela();
  }

  function renderKpis(L) {
    const ano = soma(L, (r) => r.rfAno), tri = soma(L, (r) => r.rfTri), sem = soma(L, (r) => r.rfSem);
    const prior = soma(L.filter((r) => r.priorFaixa.startsWith("Prioritário")), (r) => r.rfAno);
    const semContr = L.filter((r) => ["nao", ""].includes(norm(r.contratado)) && r.rfAno > 0);
    const vSemContr = soma(semContr, (r) => r.rfAno);
    const nProj = new Set(L.map((r) => r.projeto)).size;
    const k = [
      ["RF " + E.ano, fmtMi(ano), L.length + " linhas · " + nProj + " projetos", ""],
      ["RF 1º trimestre", fmtMi(tri), pct(tri, ano) + " do RF " + E.ano, ""],
      ["RF 1º semestre", fmtMi(sem), pct(sem, ano) + " do RF " + E.ano, ""],
      ["RF 2º semestre", fmtMi(ano - sem), pct(ano - sem, ano) + " do RF " + E.ano, ""],
      ["Em projetos prioritários (GRP)", fmtMi(prior), pct(prior, ano) + " do RF " + E.ano, ""],
      ["Sem contratação (“Não” ou vazio)", fmtMi(vSemContr), semContr.length + " linhas · " + pct(vSemContr, ano) + " do RF", vSemContr > 0 ? "alerta" : ""],
    ];
    $("#kpis").innerHTML = k.map(([r, v, s, c]) =>
      `<div class="kpi ${c}"><div class="kpi-rotulo">${esc(r)}</div><div class="kpi-valor">${esc(v)}</div><div class="kpi-sub">${esc(s)}</div></div>`
    ).join("");
    // valor exato no title
    const exatos = [ano, tri, sem, ano - sem, prior, vSemContr];
    $$(".kpi-valor", $("#kpis")).forEach((el, i) => (el.title = fmtBRL.format(exatos[i])));
  }

  function linhaBarra({ rotulo, segs, total, max, clique, tipRot }) {
    const largura = max > 0 ? Math.max(0, (total / max) * 100) : 0;
    const segHtml = segs.filter((s) => s.v > 0).map((s) => {
      const w = total > 0 ? (s.v / total) * 100 : 0;
      const tipTxt = `<b>${esc(tipRot || rotulo)}</b><br>${esc(s.nome)}: ${fmtBRL.format(s.v)} (${pct(s.v, total)})`;
      return `<div class="seg ${s.classe || ""}" style="flex:${w} 0 0;background:${s.cor || ""}" data-tip="${esc(tipTxt)}"></div>`;
    }).join("");
    return `<div class="barra-linha${clique ? " clicavel" : ""}"${clique ? ` data-clique="${esc(clique)}"` : ""}>
      <div class="barra-rotulo" title="${esc(rotulo)}">${esc(rotulo)}</div>
      <div><div class="barra-trilho" style="width:${largura}%">${segHtml}</div></div>
      <div class="barra-valor num">${fmtMi(total)}</div></div>`;
  }

  function renderCadencia(L) {
    const grupos = agrupa(L, (r) => r.sup);
    const lista = Object.entries(grupos).sort((a, b) => soma(b[1], (r) => r.rfAno) - soma(a[1], (r) => r.rfAno));
    if (lista.length > 1) lista.push(["Total", L]);
    const max = Math.max(...lista.map(([, g]) => soma(g, (r) => r.rfAno)), 1);
    const partes = [["1º tri", "rfTri", "var(--cad-1)", false], ["2º tri", "q2", "var(--cad-2)", false], ["2º sem", "h2", "var(--cad-3)", true]];
    let html = `<div class="legenda">${partes.map(([n, , c]) => `<span><i style="background:${c}"></i>${n}</span>`).join("")}</div>`;
    html += lista.map(([sup, g]) => {
      const total = soma(g, (r) => r.rfAno);
      const segs = partes.map(([n, k, c, claro]) => ({ n, v: soma(g, (r) => r[k]), c, claro }));
      const w = (total / max) * 100;
      const segHtml = segs.filter((s) => s.v > 0).map((s) => {
        const p = s.v / total;
        const tipTxt = `<b>${esc(sup)}</b><br>${s.n}: ${fmtBRL.format(s.v)} (${pct(s.v, total)})`;
        return `<div class="seg cad-seg-rot${s.claro ? " claro" : ""}" style="flex:${p * 100} 0 0;background:${s.c}" data-tip="${esc(tipTxt)}">${p * w >= 12 ? fmtPct.format(p) : ""}</div>`;
      }).join("");
      const clique = sup !== "Total" ? ` data-clique="sup|${esc(sup)}"` : "";
      return `<div class="cad-bloco${clique ? " clicavel" : ""}"${clique}><b>${esc(sup)}</b><div><div class="barra-trilho" style="width:${w}%">${segHtml}</div></div><div class="num" style="text-align:right">${fmtMi(total)}</div></div>`;
    }).join("");
    const neg = L.filter((r) => r.q2 < -0.5 || r.h2 < -0.5);
    if (neg.length) html += `<p class="nota" style="color:var(--laranja-texto)">⚠ ${neg.length} linha(s) com RF 1º sem. menor que o RF tri, ou RF ano menor que o 1º sem. Confira na planilha: ${neg.map((r) => esc(r.sac)).join(", ")}.</p>`;
    $("#grafCadencia").innerHTML = html;
  }

  function agrupa(L, f) {
    const g = {};
    for (const r of L) (g[f(r)] = g[f(r)] || []).push(r);
    return g;
  }

  function renderAegea(L) {
    const g = agrupa(L, (r) => r.aegea || "(vazio)");
    const lista = Object.entries(g).map(([k, rs]) => ({ k, rs, t: soma(rs, (r) => r.rfAno) })).sort((a, b) => b.t - a.t);
    const max = Math.max(...lista.map((x) => x.t), 1);
    const sups = [...new Set(E.linhas.map((r) => r.sup))].sort((a, b) => (a === "Leste" ? -1 : b === "Leste" ? 1 : a.localeCompare(b)));
    const cor = (s) => (s === "Leste" ? "var(--serie-leste)" : s === "Interior" ? "var(--serie-interior)" : "var(--azul-claro)");
    let html = `<div class="legenda">${sups.map((s) => `<span><i style="background:${cor(s)}"></i>${esc(s)}</span>`).join("")}</div><div class="barras">`;
    html += lista.map((x) => linhaBarra({
      rotulo: x.k, total: x.t, max, clique: "aegea|" + x.k,
      segs: sups.map((s) => ({ nome: s, v: soma(x.rs.filter((r) => r.sup === s), (r) => r.rfAno), cor: cor(s) })),
    })).join("");
    $("#grafAegea").innerHTML = html + "</div>";
  }

  const ST_ORDEM = ["Sim", "Em andamento", "Parcial", "Não", "N/A", "(vazio)"];
  function classeStatus(v) {
    const n = norm(v);
    if (n === "sim") return "sim";
    if (n === "em andamento") return "andamento";
    if (n === "parcial") return "parcial";
    if (n === "nao") return "nao";
    if (n === "n/a" || n === "na") return "na";
    if (!n) return "vazio";
    return "na";
  }
  const COR_ST = { sim: "var(--st-sim)", andamento: "var(--st-andamento)", parcial: "var(--st-parcial)", nao: "var(--st-nao)", na: "var(--st-na)", vazio: "" };
  function rotuloStatus(v) { return v ? v : "(vazio)"; }

  function renderProntidao(L) {
    const total = soma(L, (r) => r.rfAno);
    const presentes = new Set();
    for (const [k] of PRONTIDAO) for (const r of L) presentes.add(rotuloStatus(r[k]));
    const ordem = ST_ORDEM.filter((s) => presentes.has(s)).concat([...presentes].filter((s) => !ST_ORDEM.includes(s)));
    let html = `<div class="legenda">${ordem.map((s) => {
      const c = classeStatus(s === "(vazio)" ? "" : s);
      return `<span><i class="${c === "vazio" ? "vazio-leg" : ""}" style="background:${COR_ST[c] || ""}"></i>${esc(s)}</span>`;
    }).join("")}</div><div class="barras">`;
    html += PRONTIDAO.map(([k, nome]) => {
      const segs = ordem.map((s) => {
        const c = classeStatus(s === "(vazio)" ? "" : s);
        const rs = L.filter((r) => rotuloStatus(r[k]) === s);
        return { nome: s + " · " + rs.length + " linha(s)", v: soma(rs, (r) => r.rfAno), cor: COR_ST[c], classe: c === "vazio" ? "vazio-seg" : "" };
      });
      return linhaBarra({ rotulo: nome, segs, total, max: total, tipRot: nome });
    }).join("");
    $("#grafProntidao").innerHTML = html + "</div>";
  }

  function renderFocal(L) {
    const g = agrupa(L, (r) => r.focal);
    const lista = Object.entries(g).map(([k, rs]) => ({ k, rs, t: soma(rs, (r) => r.rfAno) })).sort((a, b) => b.t - a.t);
    const max = Math.max(...lista.map((x) => x.t), 1);
    const sups = [...new Set(E.linhas.map((r) => r.sup))].sort((a, b) => (a === "Leste" ? -1 : b === "Leste" ? 1 : a.localeCompare(b)));
    const cor = (s) => (s === "Leste" ? "var(--serie-leste)" : s === "Interior" ? "var(--serie-interior)" : "var(--azul-claro)");
    let html = `<div class="legenda">${sups.map((s) => `<span><i style="background:${cor(s)}"></i>${esc(s)}</span>`).join("")}</div><div class="barras">`;
    html += lista.map((x) => linhaBarra({
      rotulo: x.k, total: x.t, max, clique: "focal|" + x.k,
      segs: sups.map((s) => ({ nome: s, v: soma(x.rs.filter((r) => r.sup === s), (r) => r.rfAno), cor: cor(s) })),
    })).join("");
    $("#grafFocal").innerHTML = html + "</div>";
  }

  function motivosAtencao(r) {
    const m = [];
    if (r.rfAno >= LIMITE_ATENCAO && ["nao", ""].includes(norm(r.contratado))) m.push(r.contratado ? "Contratado: Não" : "Contratado: vazio");
    if (r.rfAno >= LIMITE_ATENCAO && r.h2 / r.rfAno > 0.8) m.push(fmtPct.format(r.h2 / r.rfAno) + " no 2º sem.");
    return m;
  }
  function renderAtencao(L) {
    const itens = L.map((r) => ({ r, m: motivosAtencao(r) })).filter((x) => x.m.length).sort((a, b) => b.r.rfAno - a.r.rfAno);
    if (!itens.length) { $("#listaAtencao").innerHTML = `<p class="nota">Nenhum projeto nesse critério com os filtros atuais.</p>`; return; }
    $("#listaAtencao").innerHTML = `<div class="lista-atencao">` + itens.map(({ r, m }) =>
      `<div class="item-atencao" data-abrir="${esc(r.id)}">
        <div><span class="selo ${r.sup === "Leste" ? "leste" : "interior"}">${esc(r.sup)}</span> <b>${esc(r.sac)}</b> · <span class="num">${fmtMi(r.rfAno)}</span></div>
        <div>${esc(r.desc)}</div>
        <div class="motivos">${m.map((x) => `<span class="selo parcial">${esc(x)}</span>`).join("")}</div>
      </div>`).join("") + `</div>`;
  }

  // ---------- Tabela ----------
  // [chave de ordenação, título, tipo, largura]. Tipo: t texto, n número, s situação.
  const COL_TAB = [
    ["sup", "Sup. / Bloco", "t", "66px"], ["sac", "Projeto", "t", ""], ["aegea", "Tipo AEGEA", "t", "96px"],
    ["resp", "Resp. PEP", "t", "76px"], ["focal", "Ponto focal", "t", "88px"], ["prior", "Prior.", "t", "54px"],
    ["rfAno", "RF ANO", "n", "80px"], ["rfTri", "RF tri", "n", "74px"], ["rfSem", "RF 1º sem", "n", "78px"], ["h2", "RF 2º sem", "n", "78px"],
    ["contratado", "Contratado", "s", "90px"], ["projEng", "Proj. eng.", "s", "64px"], ["desap", "Desapr.", "s", "62px"], ["lic", "Licenças", "s", "62px"],
    // Opcionais (desmarcadas no início; ligam pelo botão "Colunas")
    ["unidade", "Unidade", "t", "110px"], ["tipoProj", "Tipo de projeto", "t", "110px"], ["macro", "Tipo Macro", "t", "90px"],
  ];
  const COL_OPCIONAIS = ["unidade", "tipoProj", "macro"];
  // Nome completo de cada coluna na lista "Colunas"
  const NOME_COL = { sup: "Superintendência / Bloco", sac: "Projeto (SAC e descrição)", resp: "Responsabilidade PEP", prior: "Prioritário", rfTri: "RF tri", rfSem: "RF 1º sem", h2: "RF 2º sem", projEng: "Projeto de engenharia", desap: "Desapropriação" };
  const CHAVE_COLS = ESCOPO + "__colunas_rf";
  const colsPadrao = () => COL_TAB.map((c) => c[0]).filter((k) => !COL_OPCIONAIS.includes(k));
  let colsVisiveis;
  try { colsVisiveis = JSON.parse(localStorage.getItem(CHAVE_COLS) || "null"); } catch (e) { colsVisiveis = null; }
  if (!Array.isArray(colsVisiveis)) colsVisiveis = colsPadrao();
  const colsAtivas = () => COL_TAB.filter((c) => c[0] === "sac" || colsVisiveis.includes(c[0]));

  function montaColunasRF() {
    const painel = $("#colunasRF .multi-painel");
    painel.innerHTML = COL_TAB.map(([k, n]) => {
      const nome = k === "rfAno" ? "RF " + (E.ano || "ANO") : NOME_COL[k] || n;
      const fixa = k === "sac";
      return `<label class="multi-op"${fixa ? ' title="Sempre visível"' : ""}><input type="checkbox" data-col-rf value="${k}"${fixa || colsVisiveis.includes(k) ? " checked" : ""}${fixa ? " disabled" : ""}> ${esc(nome)}</label>`;
    }).join("") + `<button type="button" class="multi-restaurar" data-col-rf-padrao>Voltar ao padrão</button>`;
  }

  function selo(v) { return `<span class="selo ${classeStatus(v)}" title="${esc(v || "vazio")}">${esc(v || "vazio")}</span>`; }
  const seloSup = (r) => `<span class="selo ${r.sup === "Leste" ? "leste" : "interior"}">${esc(r.sup)}</span>`;
  function nomeCurto(n) {
    const p = String(n || "").split(/\s+/).filter(Boolean);
    return p.length > 2 ? p[0] + " " + p[p.length - 1] : n;
  }
  const blocoCurto = (b) => String(b || "").replace(/^bloco\s*/i, "B");

  function renderTabela() {
    if (!E.linhas.length) return;
    const L = filtradas();
    const { col, dir } = E.ordem;
    const tipo = (COL_TAB.find((c) => c[0] === col) || [])[2];
    const chave = (r) => (col === "sup" ? r.sup + "|" + r.bloco : r[col]);
    L.sort((a, b) => (tipo === "n" ? (a[col] - b[col]) : String(chave(a)).localeCompare(String(chave(b)), "pt-BR", { numeric: true })) * dir);
    const COLS = colsAtivas();
    $("#qtdTabela").textContent = L.length + " linha(s)";
    $("#tabela colgroup").innerHTML = COLS.map((c) => `<col${c[3] ? ` style="width:${c[3]}"` : ""}>`).join("");
    // A coluna Projeto fica com o que sobra: garante pelo menos 220 px (com colunas a mais, a tabela rola para o lado).
    const px = COLS.reduce((t, c) => t + (/px$/.test(c[3]) ? parseFloat(c[3]) : 0), 0);
    const pct = COLS.reduce((t, c) => t + (/%$/.test(c[3]) ? parseFloat(c[3]) / 100 : 0), 0);
    $("#tabela").style.minWidth = Math.ceil((px + 220) / Math.max(1 - pct, 0.2)) + "px";
    $("#tabela thead").innerHTML = "<tr>" + COLS.map(([k, n, t]) => {
      const nome = k === "rfAno" ? "RF " + E.ano : n;
      const seta = col === k ? ` <span class="seta">${dir > 0 ? "▲" : "▼"}</span>` : "";
      return `<th data-ordem="${k}" class="${t === "n" ? "num" : ""}">${esc(nome)}${seta}</th>`;
    }).join("") + "</tr>";
    if ($("#colunasRF .multi-painel").hidden) montaColunasRF();
    $("#tabela tbody").innerHTML = L.map((r) => {
      const temAcomp = E.acomp[r.id] && E.acomp[r.id].texto;
      const cels = COLS.map(([k, , t]) => {
        if (k === "sup") return `<td>${seloSup(r)}<div class="sub">${esc(blocoCurto(r.bloco))}</div></td>`;
        if (k === "sac") return `<td class="proj"><b>${esc(r.sac)}</b>${temAcomp ? ' <span class="marca-acomp" title="Tem acompanhamento">✎</span>' : ""}<div>${esc(r.desc)}</div></td>`;
        if (k === "focal") return `<td title="${esc(r.focal)}">${esc(nomeCurto(r.focal))}</td>`;
        if (k === "prior") return `<td>${/^grp/i.test(r.prior) ? `<span class="selo prior">${esc(r.prior)}</span>` : esc(r.prior)}</td>`;
        if (t === "n") return `<td class="num${r[k] < -0.5 ? " neg" : ""}" title="${esc(fmtBRL.format(r[k]))}">${fmtNum.format(r[k])}</td>`;
        if (t === "s") return `<td>${selo(r[k])}</td>`;
        return `<td>${esc(r[k])}</td>`;
      }).join("");
      return `<tr class="linha" data-id="${esc(r.id)}" title="Clique para ver o detalhe e o acompanhamento">${cels}</tr>`;
    }).join("");
    const tot = (k) => fmtNum.format(soma(L, (r) => r[k]));
    $("#tabela tfoot").innerHTML = "<tr>" + COLS.map(([k, , t], i) => {
      if (i === 0) return `<td>Total</td>`;
      return t === "n" ? `<td class="num">${tot(k)}</td>` : "<td></td>";
    }).join("") + "</tr>";
  }

  // ---------- Pop-up do projeto ----------
  function abrirModal(id) {
    const r = E.linhas.find((x) => x.id === id);
    if (!r) return;
    E.aberto = id;
    const a = E.acomp[id] || {};
    const meta = a.atualizado ? "Última atualização: " + new Date(a.atualizado).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "";
    const campo = (rot, v) => `<div class="m-campo"><span>${esc(rot)}</span><b>${esc(v || "—")}</b></div>`;
    const valor = (rot, v, sub) => `<div class="m-valor"><span>${esc(rot)}</span><b class="num">${fmtBRL.format(v)}</b>${sub ? `<em>${esc(sub)}</em>` : ""}</div>`;
    $("#modalCaixa").innerHTML = `
      <div class="m-topo">
        <div>${seloSup(r)} <span class="m-sac">${esc(r.sac)}</span> ${/^grp/i.test(r.prior) ? `<span class="selo prior">${esc(r.prior)}</span>` : ""}
          <h2 id="modalTitulo">${esc(r.desc)}</h2></div>
        <button type="button" class="m-fechar" data-fechar aria-label="Fechar">✕</button>
      </div>
      <div class="m-valores">
        ${valor("RF " + E.ano, r.rfAno)}
        ${valor("RF 1º trimestre", r.rfTri, pct(r.rfTri, r.rfAno) + " do ano")}
        ${valor("RF 1º semestre", r.rfSem, pct(r.rfSem, r.rfAno) + " do ano")}
        ${valor("RF 2º semestre", r.h2, pct(r.h2, r.rfAno) + " do ano")}
      </div>
      <div class="m-prontidao">${PRONTIDAO.map(([k, n]) => `<div><span>${esc(n)}</span>${selo(r[k])}</div>`).join("")}</div>
      <div class="m-campos">
        ${campo("Bloco", r.bloco)}${campo("Unidade", r.unidade)}${campo("Projeto", r.projeto)}${campo("Ponto focal", r.focal)}
        ${campo("Tipo de projeto", r.tipoProj)}${campo("Tipo macro", r.macro)}${campo("Tipo AEGEA", r.aegea)}${campo("Responsabilidade PEP", r.resp)}
        ${campo("Grupo classificação", r.grupo)}${campo("Categoria", r.categoria)}
      </div>
      <h4>Acompanhamento</h4>
      <textarea data-acomp="${esc(id)}" placeholder="Registre o andamento deste projeto…">${esc(a.texto || "")}</textarea>
      <div class="m-rodape">
        <span class="meta-acomp">${esc(meta)}</span>
        <span><button class="btn-limpar" type="button" data-fechar>Fechar</button>
        <button class="btn-sec" type="button" data-salvar="${esc(id)}">Salvar acompanhamento</button></span>
      </div>`;
    $("#modal").hidden = false;
    document.body.classList.add("modal-aberto");
    $("#modalCaixa textarea").focus();
  }
  function fecharModal() {
    $("#modal").hidden = true;
    document.body.classList.remove("modal-aberto");
    E.aberto = null;
  }
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && !$("#modal").hidden) fecharModal(); });

  async function salvarAcomp(id) {
    const ta = document.querySelector(`textarea[data-acomp="${CSS.escape(id)}"]`);
    if (!ta) return;
    const texto = ta.value.trim();
    const agora = new Date().toISOString();
    const r = E.linhas.find((x) => x.id === id) || {};
    const altera = (d) => {
      juntaAcomp(d, E.acompMigrar); // traz o que estava na subpasta
      d[id] = { texto, atualizado: agora, descricao: r.desc || "" };
      if (!texto) delete d[id];
    };
    try {
      if (pasta && pasta.handleAtual) {
        E.acomp = await pasta.atualizarJson(ARQ_ACOMP, altera);
        E.acompMigrar = {};
        aviso("Acompanhamento gravado em “" + E.pastaNome + "/" + ARQ_ACOMP + "”.");
      } else {
        const d = JSON.parse(localStorage.getItem(ESCOPO + "__acompanhamento") || "{}");
        altera(d);
        localStorage.setItem(ESCOPO + "__acompanhamento", JSON.stringify(d));
        E.acomp = d;
        aviso("Acompanhamento salvo só neste navegador. Conecte a pasta para compartilhar.", false);
      }
      renderTabela();
      if (E.aberto === id) {
        const m = $("#modalCaixa .meta-acomp");
        if (m) m.textContent = "Salvo · " + new Date(agora).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
      }
    } catch (e) {
      aviso("Não foi possível gravar: " + (e.message || e), true);
    }
  }

  function exportaCsv() {
    const L = filtradas();
    const cols = [["sup", "Superintendência"], ["bloco", "Bloco"], ["unidade", "Unidade"], ["projeto", "Projeto"], ["sac", "Projeto SAC"],
      ["desc", "Descrição"], ["tipoProj", "Tipo de Projeto"], ["macro", "Tipo Macro"], ["aegea", "Tipo AEGEA"], ["resp", "Responsabilidade PEP"],
      ["focal", "Ponto Focal"], ["prior", "Prioritário"], ["rfAno", "RF " + E.ano], ["rfTri", "RF Tri"], ["rfSem", "RF 1 Sem."], ["h2", "RF 2º Sem."],
      ["contratado", "Contratado"], ["projEng", "Projeto Engenharia"], ["desap", "Desapropriação"], ["lic", "Licenças"], ["obs", "Observações"]];
    const q = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    const linhas = [cols.map((c) => q(c[1])).join(";"), "Acompanhamento"].join(";");
    const corpo = L.map((r) => cols.map(([k]) => (typeof r[k] === "number" ? r[k].toFixed(2).replace(".", ",") : q(r[k]))).concat(q((E.acomp[r.id] || {}).texto || "")).join(";"));
    const blob = new Blob(["﻿" + [linhas].concat(corpo).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "capex_" + E.ano + "_filtrado.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function atualizaMulti(k) {
    const box = document.querySelector(`[data-filtro-multi="${k}"]`);
    if (!box) return;
    const marcados = E.filtros[k] || [];
    const btn = $(".multi-btn", box);
    btn.textContent = !marcados.length ? (ROT_FILTRO[k] || "Todos") : marcados.length <= 2 ? marcados.join(", ") : marcados.length + " selecionados";
    btn.title = marcados.join(", ");
    btn.classList.toggle("ativo", marcados.length > 0);
  }
  document.addEventListener("click", (ev) => {
    const btn = ev.target.closest(".multi-btn");
    for (const p of $$(".multi-painel")) {
      if (btn && p.parentNode === btn.parentNode) p.hidden = !p.hidden;
      else if (!ev.target.closest(".multi-painel")) p.hidden = true;
    }
  });

  // ---------- Eventos ----------
  document.addEventListener("change", (ev) => {
    const k = ev.target.dataset && ev.target.dataset.filtro;
    if (k) { E.filtros[k] = ev.target.value; ev.target.classList.toggle("ativo", !!ev.target.value); render(); return; }
    const km = ev.target.dataset && ev.target.dataset.multi;
    if (km) {
      E.filtros[km] = $$(`input[data-multi="${km}"]:checked`).map((i) => i.value);
      const todos = $(`input[data-multi-todos="${km}"]`);
      if (todos) todos.checked = !E.filtros[km].length;
      atualizaMulti(km); render(); return;
    }
    const kt = ev.target.dataset && ev.target.dataset.multiTodos;
    if (kt) { E.filtros[kt] = []; $$(`input[data-multi="${kt}"]`).forEach((i) => (i.checked = false)); ev.target.checked = true; atualizaMulti(kt); render(); }
  });
  $("#colunasRF").addEventListener("change", (ev) => {
    if (!ev.target.matches("[data-col-rf]")) return;
    colsVisiveis = $$("#colunasRF input[data-col-rf]:checked").map((i) => i.value);
    try { localStorage.setItem(CHAVE_COLS, JSON.stringify(colsVisiveis)); } catch (e) { /* ok */ }
    renderTabela();
  });
  $("#colunasRF").addEventListener("click", (ev) => {
    if (!ev.target.closest("[data-col-rf-padrao]")) return;
    colsVisiveis = colsPadrao();
    try { localStorage.setItem(CHAVE_COLS, JSON.stringify(colsVisiveis)); } catch (e) { /* ok */ }
    montaColunasRF(); renderTabela();
  });
  $("#busca").addEventListener("input", (ev) => { E.busca = ev.target.value; render(); });
  $("#btnLimpar").addEventListener("click", () => { E.filtros = {}; E.busca = ""; $("#busca").value = ""; montaFiltros(); render(); });
  $("#btnCsv").addEventListener("click", exportaCsv);
  document.addEventListener("click", (ev) => {
    if (ev.target.closest("[data-fechar]") || ev.target.id === "modal") { fecharModal(); return; }
    const c = ev.target.closest("[data-clique]");
    if (c) { const [k, ...v] = c.dataset.clique.split("|"); setFiltro(k, v.join("|")); return; }
    const ab = ev.target.closest("[data-abrir]");
    if (ab) {
      abrirModal(ab.dataset.abrir);
      return;
    }
    const sv = ev.target.closest("[data-salvar]");
    if (sv) { salvarAcomp(sv.dataset.salvar); return; }
    const th = ev.target.closest("#tabela th[data-ordem]");
    if (th) {
      const k = th.dataset.ordem;
      E.ordem = { col: k, dir: E.ordem.col === k ? -E.ordem.dir : (COL_TAB.find((x) => x[0] === k)[2] === "n" ? -1 : 1) };
      renderTabela(); return;
    }
    const tr = ev.target.closest("tr.linha");
    if (tr) { abrirModal(tr.dataset.id); }
  });

  $("#btnPasta").addEventListener("click", async () => {
    if (!pasta || !pasta.suportado) {
      aviso("Este navegador não conecta pastas com gravação. Use o Chrome ou o Edge no computador, ou o “Modo alternativo” (só leitura).", true);
      $("#btnAlt").hidden = false;
      return;
    }
    const r = await pasta.escolher();
    if (r) { r.escolhida = true; aoConectar(r); }
    else $("#btnAlt").hidden = false;
  });
  $("#btnTrocarPasta").addEventListener("click", () => $("#btnPasta").click());
  $("#btnAlt").addEventListener("click", async () => {
    if (!pasta) return;
    const r = await pasta.escolherClassico();
    if (r) { await aoConectar(r); aviso("Modo alternativo: a pasta foi lida, mas o acompanhamento fica só neste navegador.", false); }
  });
  $("#selArquivo").addEventListener("change", (ev) => { const it = E.arquivos[+ev.target.value]; if (it) carregaDaPasta(it); });
  $("#inpArquivo").addEventListener("change", async (ev) => {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    if (window.AbasPainel && window.AbasPainel.ativa() !== "capex") {
      await window.AbasPainel.abrirArquivo(f);
      ev.target.value = "";
      return;
    }
    try {
      aplicaBase(lerPlanilha(await f.arrayBuffer(), f.name), { tipo: "arquivo", nome: f.name, modificado: new Date(f.lastModified) });
      if (!(pasta && pasta.handleAtual)) carregaAcompanhamento();
    } catch (e) { aviso("Erro ao ler a planilha: " + (e.message || e), true); }
    ev.target.value = "";
  });

  // ---------- Início ----------
  if (pasta && !pasta.suportado) $("#btnAlt").hidden = false;
  if (window.CAPEX_EMBUTIDO) {
    const emb = window.CAPEX_EMBUTIDO;
    try {
      const base = converterMatriz(emb.matriz, emb.iCab || 0);
      aplicaBase(base, { tipo: "embutido", nome: emb.nome, modificado: emb.modificado ? new Date(emb.modificado) : null });
      carregaAcompanhamento();
    } catch (e) { aviso("Erro na cópia embutida: " + e.message, true); }
  }
  if (pasta) pasta.reconectarAoAbrir(aoConectar, "#btnPasta");

  window.PainelCapex = { E, lerPlanilha, converterMatriz, versao: VERSAO };
})();
