/* Painel CAPEX · Leste e Interior — lê a planilha de CAPEX da pasta conectada (OneDrive). */
(function () {
  "use strict";

  const VERSAO = "v27";
  const ESCOPO = "capex_pred";
  const ARQ_ACOMP = "capex2027_acompanhamento.json";
  const LIMITE_ATENCAO = 1e6;
  // O acompanhamento é gravado sempre na pasta da planilha de CAPEX (2027_CAPEX), qualquer que seja a pasta conectada
  // (ela mesma ou uma acima). O nome da pasta de cima muda de um computador para outro; a da planilha, não.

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
    sup: ["superintendencia"], unidade: ["unidade", "unidade (cidade/distrito)"], projeto: ["projeto"], sac: ["projeto sac", "id sac"], desc: ["descricao"], descSup: ["descricao sup", "descricao sup."],
    tipoProj: ["tipo de projeto"], macro: ["tipo macro", "grupo macro"], aegea: ["tipo aegea"], resp: ["responsabilidade pep"],
    cesta: ["cesta projeto", "cesta do projeto", "cesta"], pep: ["pep", "elemento pep"],
    grupo: ["grupo classificacao"], focal: ["ponto focal gerencial", "ponto focal"], categoria: ["categoria de projeto"],
    prior: ["prioritario?", "prioritario"], rfTri: ["rf tri", "rf 1 tri", "rf 1º tri"], rfSem: ["rf 1 sem.", "rf 1 sem", "rf 1º sem."],
    contratado: ["contratado"], projEng: ["projeto engenharia"], desap: ["desapropriacao"], lic: ["licencas"], obs: ["observacoes"],
  };
  const PRONTIDAO = [
    ["contratado", "Contratado"], ["projEng", "Projeto de engenharia"], ["desap", "Desapropriação"], ["lic", "Licenças"],
  ];
  // Opções das listas do pop-up (a situação pode ser alterada no painel, sem mexer na planilha).
  const OPCOES_SITUACAO = {
    contratado: ["Em andamento", "Não", "Sim", "N/A"],
    projEng: ["Sim", "Não", "N/A"],
    desap: ["Sim", "Não", "N/A"],
    lic: ["Sim", "Não", "N/A"],
  };
  // As alterações ficam no mesmo arquivo do acompanhamento, uma entrada por linha da planilha.
  const PREFIXO_SIT = "situacao::";

  // Coluna do RF do ano: aceita "RF 2027", "RF2027", "RF_2027", "RF - 2027", "RF 2027 (R$)", "RF Ano 2027"...
  // Não confunde com "RF Tri" / "RF 1º Sem.".
  const ehParcial = (c) => /\b(tri|trim|sem|semestre|mes)\b/.test(c) || /\d\s*(º|o)?\s*(tri|sem)/.test(c);
  function pontuaAno(c) {
    if (!c || ehParcial(c)) return 0;
    if (/^rf\s*[-_:]?\s*20\d\d$/.test(c)) return 3;
    if (/^20\d\d$/.test(c)) return 2; // formato com um ano por coluna (2027, 2028…)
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
    if (window.planilhaCompleta && !window.planilhaCompleta(buffer)) throw new Error("O arquivo chegou incompleto (o OneDrive ainda pode estar baixando ou sincronizando). Espere terminar — ou clique com o botão direito › “Sempre manter neste dispositivo” — e recarregue a página.");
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
    let iAno = achaColAno(cab);
    if (iAno < 0) throw new Error("A planilha não tem a coluna “RF <ano>” (ex.: RF 2027).");
    // Colunas de ano: "RF 2027" ou um ano por coluna (2027, 2028, … 2031).
    const colsAno = [];
    cab.forEach((c, i) => {
      const y = (c.match(/^(rf\s*[-_:]?\s*)?(20\d\d)$/) || [])[2];
      if (y && !colsAno.some((x) => x.y === y)) colsAno.push({ i, y });
    });
    const anoCab = (cab[iAno].match(/20\d\d/) || [])[0];
    const anoArq = (String(nomeArquivo || "").match(/20\d\d/) || [])[0];
    if (anoCab && !colsAno.some((x) => x.y === anoCab)) colsAno.push({ i: iAno, y: anoCab });
    colsAno.sort((a, b) => a.y - b.y);
    if (colsAno.length > 1) iAno = colsAno[0].i; // o RF do ano é o primeiro ano do plano
    const ano = (colsAno.length ? colsAno[0].y : "") || anoArq || String(new Date().getFullYear() + 1);
    const anos = colsAno.length ? colsAno.map((x) => x.y) : [ano];
    const cadencia = idx.rfTri >= 0 && idx.rfSem >= 0;
    const nomeCol = {};
    for (const k of Object.keys(idx)) if (idx[k] >= 0) nomeCol[k] = String(m[iCab][idx[k]]).replace(/\s+/g, " ").trim();
    const faltando = ["sup", "desc"].filter((k) => idx[k] < 0);
    const NOME_FALTA = { sup: "Superintendência", desc: "Descrição" };
    if (faltando.length) throw new Error("Colunas não encontradas na planilha: " + faltando.map((k) => NOME_FALTA[k]).join(", ") + ". Cabeçalho lido: " + (m[iCab] || []).filter((c) => c != null && c !== "").join(" | "));

    const v = (l, k) => (idx[k] >= 0 ? l[idx[k]] : null);
    const n = (x) => (typeof x === "number" ? x : x == null || x === "" ? 0 : Number(String(x).replace(/\./g, "").replace(",", ".")) || 0);
    const txt = (x) => (x == null ? "" : String(x).trim());

    const linhas = [];
    const vistosId = {};
    for (let i = iCab + 1; i < m.length; i++) {
      const l = m[i];
      if (!l || l.every((c) => c == null || c === "")) continue;
      if (!txt(v(l, "desc")) && !txt(v(l, "sac"))) continue;
      const r = {};
      for (const k of Object.keys(COLS)) r[k] = txt(v(l, k));
      r.rfAno = n(l[iAno]); r.rfTri = n(v(l, "rfTri")); r.rfSem = n(v(l, "rfSem"));
      r.total = 0;
      for (const { i: ia, y } of colsAno) { r["a" + y] = n(l[ia]); r.total += r["a" + y]; }
      if (!colsAno.length) { r["a" + ano] = r.rfAno; r.total = r.rfAno; }
      r.supOriginal = r.sup;
      r.sup = r.sup ? titulo(r.sup) : "(sem superintendência)";
      r.focalOriginal = r.focal;
      r.prior = r.prior || "";
      r.priorFaixa = /^grp/i.test(r.prior) ? "Prioritário (GRP)" : "Não prioritário";
      for (const [k] of PRONTIDAO) r[k] = r[k] === "0" ? "" : r[k] || ""; // célula com 0 = sem informação
      // chave: identifica o projeto no acompanhamento (o SAC). id: identifica a linha (o SAC pode repetir).
      r.chave = r.sac || r.projeto + "|" + r.unidade + "|" + i;
      vistosId[r.chave] = (vistosId[r.chave] || 0) + 1;
      r.id = vistosId[r.chave] > 1 ? r.chave + "#" + vistosId[r.chave] : r.chave;
      r.chaveLinha = r.descSup ? r.chave + " | " + r.descSup : r.id;
      r.chaveAcomp = r.descSup ? r.chaveLinha : r.chave;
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
      r.focal = Object.keys(g).sort((a, b) => g[b] - g[a])[0] || (idx.focal >= 0 ? "(sem ponto focal)" : "");
    }
    const temCol = new Set(Object.keys(idx).filter((k) => idx[k] >= 0));
    return { ano, anos, cadencia, temCol, nomeCol, linhas };
  }

  // ---------- Estado ----------
  const E = {
    ano: "2027", anos: ["2027"], cadencia: true, temCol: new Set(), nomeCol: {}, dimA: "aegea", dimB: "focal",
    linhas: [], filtros: {}, busca: "", ordem: { col: "rfAno", dir: -1 },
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

  // ---------- Registros de acompanhamento (skill registro-json) ----------
  // Um histórico por linha (SAC + Descrição Sup.): etapa, texto, data e hora. Só cresce; várias pessoas gravam no mesmo arquivo.
  // Fica em 2027_CAPEX/Registros JSON/, na pasta da planilha, qualquer que seja a pasta conectada.
  const ARQ_REG = "capex2027_registros.json";
  const mesHoje = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };
  const reg = typeof criaRegistro === "function" ? criaRegistro({
    pasta: () => (pasta && pasta.handleAtual ? { pastaAtual: pasta.handleAtual, lerJson: pasta.lerJson, atualizarJson: pasta.atualizarJson } : null),
    arquivo: () => (E.dirAcomp ? E.dirAcomp + "/" : "") + "Registros JSON/" + ARQ_REG,
    categorias: ["Contratação", "Projeto de engenharia", "Licença", "Desapropriação", "Execução", "Pendência"],
    rotuloCategoria: "Etapa",
    placeholder: "Ex.: contrato assinado em 10/01; ordem de início prevista para fevereiro.",
    rotuloValor: "RF do ano",
    migrar: () => migradosDoAcomp(),
    embutido: () => (window.CapexPacote && window.CapexPacote.gerado ? window.CapexPacote.registros || {} : null),
  }) : null;
  // O acompanhamento de texto único (até a v25) entra como o primeiro registro de cada linha.
  function migradosDoAcomp() {
    const d = {};
    for (const r of E.linhas || []) {
      const a = acompDe(r).a;
      if (!a || !a.texto || !a.atualizado) continue;
      d[r.chaveAcomp] = { nome: r.sac + " · " + descLinha(r), grupo: r.sup || "", hist: [{ em: a.atualizado, txt: a.texto }] };
    }
    return d;
  }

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
    E.todosArquivos = r.arquivos;
    $("#btnAlt").hidden = true;
    mostraFaixaPasta(r, soCapex.length > 0);
    if (!planilhas.length) {
      aviso("A pasta “" + r.pasta + "” não tem planilhas .xlsx. Escolha a pasta 2027_CAPEX, ou uma pasta acima dela.", true);
      return;
    }
    const sel = $("#selArquivo");
    const padrao = escolheArquivoPadrao(planilhas);
    defineLocalAcomp(padrao);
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
      }, buf);
    } catch (e) {
      aviso("Erro ao ler “" + item.nome + "”: " + (e.message || e), true);
    }
  }

  // Onde fica o acompanhamento: na pasta da planilha de CAPEX, dentro da pasta conectada.
  function defineLocalAcomp(item) {
    const partes = String(item.nome).split("/");
    partes.pop();
    E.dirAcomp = partes.join("/");
    E.caminhoAcomp = (E.dirAcomp ? E.dirAcomp + "/" : "") + ARQ_ACOMP;
    E.pastaAcomp = partes.length ? partes[partes.length - 1] : E.pastaNome;
    // Outros arquivos de acompanhamento na pasta conectada (ex.: gravados antes na pasta de cima): entram no próximo salvamento.
    E.jsonsOutros = (E.todosArquivos || []).filter((a) => a.nome.split("/").pop().toLowerCase() === ARQ_ACOMP && a.nome !== E.caminhoAcomp);
  }

  // Faixa fixa com o passo a passo quando a pasta conectada não tem a planilha de CAPEX.
  let pastaAnterior = null;
  function mostraFaixaPasta(r, temPlanilha) {
    const faixa = $("#faixaPasta");
    const errada = !!(pasta && pasta.handleAtual) && !temPlanilha;
    faixa.hidden = !errada;
    if (errada) faixa.querySelectorAll("[data-pasta-atual]").forEach((el) => { el.textContent = r.pasta; });
    else if (r.escolhida && pastaAnterior && norm(pastaAnterior) !== norm(r.pasta)) aviso("Pasta “" + r.pasta + "” conectada.", false);
    pastaAnterior = r.pasta;
  }

  // Junta dois conjuntos de acompanhamento; em conflito fica o mais recente.
  function juntaAcomp(base, extra) {
    for (const [id, v] of Object.entries(extra || {})) {
      if (!base[id] || String((v && v.atualizado) || "") > String(base[id].atualizado || "")) base[id] = v;
    }
    return base;
  }

  // Acompanhamento de uma linha. Antes da v21 o texto era gravado por SAC (uma entrada para todas as
  // linhas do SAC). Esse texto antigo vale para a linha certa quando dá para saber qual é: a entrada
  // guarda a Descrição Sup. desde a v17, ou o SAC tem uma linha só. Se não der, ele aparece como aviso.
  // Entradas "SAC | descrição" cuja descrição não existe mais na planilha (a Descrição Sup. foi alterada
  // depois que o texto foi salvo). A mais recente primeiro.
  function orfas(r, prefixo) {
    const ini = prefixo + r.chave + " | ";
    const atuais = new Set(E.linhas.filter((x) => x.chave === r.chave).map((x) => prefixo + x.chaveLinha));
    return Object.entries(E.acomp || {})
      .filter(([k]) => k.startsWith(ini) && !atuais.has(k))
      .map(([k, v]) => Object.assign({ descAntiga: k.slice(ini.length) }, v))
      .sort((a, b) => String(b.atualizado || "").localeCompare(String(a.atualizado || "")));
  }
  const unicaDoSac = (r) => E.linhas.filter((x) => x.chave === r.chave).length === 1;

  function acompDe(r) {
    const proprio = E.acomp[r.chaveAcomp];
    if (proprio) return { a: proprio };
    if (r.chaveAcomp === r.chave) return { a: null };
    const orf = orfas(r, "").filter((x) => x.texto);
    if (orf.length) return unicaDoSac(r) ? { a: orf[0], antigoDaLinha: true } : { a: null, antigoDoSac: orf[0] };
    const antigo = E.acomp[r.chave];
    if (!antigo || !antigo.texto) return { a: null };
    if (antigo.descricaoSup) return norm(antigo.descricaoSup) === norm(r.descSup) ? { a: antigo, antigoDaLinha: true } : { a: null };
    const linhasSac = E.linhas.filter((x) => x.chave === r.chave).length;
    return linhasSac === 1 ? { a: antigo, antigoDaLinha: true } : { a: null, antigoDoSac: antigo };
  }

  // Aplica sobre as linhas da planilha as situações alteradas no painel.
  function aplicaSituacao() {
    for (const r of E.linhas) {
      if (!r.planilha) { r.planilha = {}; for (const [k] of PRONTIDAO) r.planilha[k] = r[k]; }
      // Situação salva com uma Descrição Sup. que mudou depois: vale se o SAC tem uma linha só.
      const alt = (E.acomp && E.acomp[PREFIXO_SIT + r.chaveLinha]) || (unicaDoSac(r) && orfas(r, PREFIXO_SIT)[0]) || {};
      r.alterado = {};
      for (const [k] of PRONTIDAO) {
        const temAlt = Object.prototype.hasOwnProperty.call(alt, k);
        r[k] = temAlt ? alt[k] : r.planilha[k];
        if (temAlt) r.alterado[k] = true;
      }
    }
  }

  // Numa cópia gerada pelo "Gerar HTML", o acompanhamento começa com o que veio dentro dela
  // e o que a pessoa escrever fica no navegador, numa chave só daquela cópia.
  const PAC = window.CapexPacote && window.CapexPacote.gerado ? window.CapexPacote : null;
  const CHAVE_LOCAL = ESCOPO + "__acompanhamento" + (PAC ? "__copia_" + PAC.gerado : "");
  function acompLocal() {
    const t = localStorage.getItem(CHAVE_LOCAL);
    if (t) return JSON.parse(t);
    return PAC && PAC.acomp ? JSON.parse(JSON.stringify(PAC.acomp)) : {};
  }

  async function carregaAcompanhamento() {
    E.acomp = {};
    E.acompMigrar = {};
    if (pasta && pasta.handleAtual) {
      const caminho = E.caminhoAcomp || ARQ_ACOMP;
      try { E.acomp = (await pasta.lerJson(caminho)) || {}; } catch (e) { aviso("Não foi possível ler " + caminho + ": " + e.message, true); }
      for (const item of E.jsonsOutros || []) {
        try {
          const txt = new TextDecoder().decode(await pasta.lerConteudo(item));
          if (txt.trim()) juntaAcomp(E.acompMigrar, JSON.parse(txt));
        } catch (e) { /* arquivo antigo ilegível: ignora */ }
      }
      const novos = Object.keys(E.acompMigrar).filter((id) => !E.acomp[id] || (E.acompMigrar[id].atualizado || "") > (E.acomp[id].atualizado || ""));
      if (novos.length) {
        juntaAcomp(E.acomp, E.acompMigrar);
        aviso(novos.length + " acompanhamento(s) encontrados em " + E.jsonsOutros.map((a) => (a.nome.includes("/") ? a.nome : E.pastaNome + "/" + a.nome)).join(", ") + ". Eles entram no arquivo da pasta “" + E.pastaAcomp + "” no próximo salvamento.", false);
      } else E.acompMigrar = {};
    } else {
      try { E.acomp = acompLocal(); } catch (e) { E.acomp = {}; }
    }
    if (reg) await reg.carregar();
    atualizaStatusGravacao();
    aplicaSituacao();
    if (E.linhas.length) render();
  }

  function atualizaStatusGravacao() {
    const el = $("#statusGravacao");
    el.classList.remove("alerta");
    if (PAC) el.textContent = "Cópia gerada: registros somente leitura";
    else if (pasta && pasta.handleAtual) el.textContent = "Registros em “" + (E.pastaAcomp || E.pastaNome || "") + "/Registros JSON/" + ARQ_REG + "”";
    else el.textContent = "Conecte a pasta para registrar o acompanhamento";
  }

  // ---------- Carregar base ----------
  const TXT0 = { titCad: $("#titCad").innerHTML, notaCad: $("#notaCad").innerHTML, notaAtencao: $("#notaAtencao").innerHTML };
  const descLinha = (r) => r.descSup || r.desc;
  const faixaAnos = () => E.anos[0] + (E.anos.length > 1 ? "–" + E.anos[E.anos.length - 1] : "");
  const NOME_DIM = { aegea: "Tipo AEGEA", tipoProj: "Tipo de projeto", focal: "Ponto focal", cesta: "Cesta do projeto", macro: "Grupo Macro" };
  function ajustaFormato() {
    const t = E.temCol;
    E.dimA = t.has("aegea") ? "aegea" : "tipoProj";
    E.dimB = t.has("focal") ? "focal" : t.has("cesta") ? "cesta" : "macro";
    $("#rotDimA").textContent = NOME_DIM[E.dimA]; $("#selDimA").dataset.filtroMulti = E.dimA;
    $("#rotDimB").textContent = NOME_DIM[E.dimB];
    // Sem Ponto focal nem Cesta, o 2º gráfico usa o Grupo Macro, que já tem filtro próprio.
    $("#selDimB").dataset.filtroMulti = E.dimB === "macro" ? "_dimB" : E.dimB; $("#lblDimB").hidden = E.dimB === "macro";
    $("#titDimA").textContent = NOME_DIM[E.dimA].toLowerCase().replace("aegea", "AEGEA");
    $("#titDimB").textContent = NOME_DIM[E.dimB].toLowerCase();
    $("#rotMacro").textContent = E.nomeCol.macro || "Tipo Macro";
    $("#lblPrior").hidden = !t.has("prior");
    if (E.cadencia) {
      $("#titCad").innerHTML = TXT0.titCad; $("#notaCad").innerHTML = TXT0.notaCad; $("#notaAtencao").innerHTML = TXT0.notaAtencao;
    } else {
      $("#titCad").textContent = "CAPEX por ano · " + faixaAnos();
      $("#notaCad").textContent = "Valor de cada ano na planilha, separado por superintendência.";
      $("#notaAtencao").textContent = "Projetos com RF " + E.ano + " ≥ R$ 1 mi sem contratação (“Não” ou vazio).";
    }
    $$(".ano").forEach((el) => (el.textContent = E.ano));
    if (!colTab().cols.some((c) => c[0] === E.ordem.col)) E.ordem = { col: "rfAno", dir: -1 };
  }

  function aplicaBase(base, origem, buffer) {
    E.buffer = buffer || null;
    E.ano = base.ano;
    E.anos = base.anos || [base.ano];
    E.cadencia = base.cadencia !== false;
    E.temCol = base.temCol || new Set();
    E.nomeCol = base.nomeCol || {};
    E.linhas = base.linhas;
    E.origem = origem;
    E.filtros = {};
    E.busca = "";
    $("#busca").value = "";
    $("#vazio").hidden = true;
    $("#conteudo").hidden = false;
    const anoTit = $("#anoTitulo");
    if (anoTit) anoTit.textContent = E.ano;
    ajustaFormato();
    if (!window.AbasPainel || window.AbasPainel.ativa() === "capex") document.title = "Painel CAPEX " + E.ano + " · Leste e Interior";
    const quando = origem.modificado ? " · atualizada em " + origem.modificado.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "";
    const onde = origem.tipo === "pasta" ? "Pasta “" + origem.pasta + "” › " : origem.tipo === "embutido" ? "Cópia embutida › " : "Arquivo › ";
    $("#fonte").textContent = onde + origem.nome + quando + " · " + E.linhas.length + " linhas";
    aplicaSituacao();
    montaFiltros();
    render();
  }

  // ---------- Filtros ----------
  const ROT_FILTRO = { sup: "Todas", bloco: "Todos", macro: "Todos", aegea: "Todos", tipoProj: "Todos", resp: "Todas", focal: "Todos", cesta: "Todas", priorFaixa: "Todos" };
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
      if (b && !norm([r.projeto, r.sac, r.desc, r.descSup, r.unidade, r.focal, r.obs, r.tipoProj, r.pep, r.cesta, r.macro].join(" ")).includes(b)) return false;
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
    if (E.cadencia) renderCadencia(L); else renderAnos(L);
    renderAegea(L);
    renderProntidao(L);
    renderFocal(L);
    renderAtencao(L);
    renderTabela();
  }

  function renderKpis(L) {
    const ano = soma(L, (r) => r.rfAno);
    const semContr = L.filter((r) => ["nao", ""].includes(norm(r.contratado)) && r.rfAno > 0);
    const vSemContr = soma(semContr, (r) => r.rfAno);
    const nProj = new Set(L.map((r) => r.projeto)).size;
    const k = [["RF " + E.ano, ano, L.length + " linhas · " + nProj + " projetos", ""]];
    if (E.cadencia) {
      const tri = soma(L, (r) => r.rfTri), sem = soma(L, (r) => r.rfSem);
      const prior = soma(L.filter((r) => r.priorFaixa.startsWith("Prioritário")), (r) => r.rfAno);
      k.push(["RF 1º trimestre", tri, pct(tri, ano) + " do RF " + E.ano, ""],
        ["RF 1º semestre", sem, pct(sem, ano) + " do RF " + E.ano, ""],
        ["RF 2º semestre", ano - sem, pct(ano - sem, ano) + " do RF " + E.ano, ""],
        ["Em projetos prioritários (GRP)", prior, pct(prior, ano) + " do RF " + E.ano, ""]);
    } else {
      const [, y2, ...resto] = E.anos;
      const v2 = y2 ? soma(L, (r) => r["a" + y2]) : 0;
      if (y2) k.push(["Plano " + y2, v2, (ano ? (v2 >= ano ? "+" : "") + fmtPct.format(v2 / ano - 1) : "—") + " em relação a " + E.ano, ""]);
      if (resto.length) {
        const vr = soma(L, (r) => resto.reduce((t, y) => t + r["a" + y], 0));
        k.push(["Plano " + resto[0] + (resto.length > 1 ? "–" + resto[resto.length - 1] : ""), vr, "média de " + fmtMi(vr / resto.length) + " por ano", ""]);
      }
      const tot = soma(L, (r) => r.total);
      k.push(["Total " + faixaAnos(), tot, pct(ano, tot) + " em " + E.ano, ""]);
      const contr = soma(L.filter((r) => ["sim", "em andamento", "parcial"].includes(norm(r.contratado))), (r) => r.rfAno);
      k.push(["Contratado ou em andamento", contr, pct(contr, ano) + " do RF " + E.ano, ""]);
    }
    k.push(["Sem contratação (“Não” ou vazio)", vSemContr, semContr.length + " linhas · " + pct(vSemContr, ano) + " do RF", vSemContr > 0 ? "alerta" : ""]);
    $("#kpis").innerHTML = k.map(([r, v, s2, c]) =>
      `<div class="kpi ${c}"><div class="kpi-rotulo">${esc(r)}</div><div class="kpi-valor" title="${esc(fmtBRL.format(v))}">${esc(fmtMi(v))}</div><div class="kpi-sub">${esc(s2)}</div></div>`
    ).join("");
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

  const ordemSups = () => [...new Set(E.linhas.map((r) => r.sup))].sort((a, b) => (a === "Leste" ? -1 : b === "Leste" ? 1 : a.localeCompare(b)));
  const corSup = (s) => (s === "Leste" ? "var(--serie-leste)" : s === "Interior" ? "var(--serie-interior)" : "var(--azul-claro)");
  function renderAnos(L) {
    const sups = ordemSups();
    const max = Math.max(...E.anos.map((y) => soma(L, (r) => r["a" + y])), 1);
    let html = `<div class="legenda">${sups.map((s) => `<span><i style="background:${corSup(s)}"></i>${esc(s)}</span>`).join("")}</div><div class="barras">`;
    html += E.anos.map((y) => linhaBarra({
      rotulo: String(y), total: soma(L, (r) => r["a" + y]), max, tipRot: "Ano " + y,
      segs: sups.map((s) => ({ nome: s, v: soma(L.filter((r) => r.sup === s), (r) => r["a" + y]), cor: corSup(s) })),
    })).join("");
    $("#grafCadencia").innerHTML = html + "</div>";
  }

  function agrupa(L, f) {
    const g = {};
    for (const r of L) (g[f(r)] = g[f(r)] || []).push(r);
    return g;
  }

  function renderAegea(L) {
    const g = agrupa(L, (r) => r[E.dimA] || "(vazio)");
    const lista = Object.entries(g).map(([k, rs]) => ({ k, rs, t: soma(rs, (r) => r.rfAno) })).sort((a, b) => b.t - a.t);
    const max = Math.max(...lista.map((x) => x.t), 1);
    const sups = [...new Set(E.linhas.map((r) => r.sup))].sort((a, b) => (a === "Leste" ? -1 : b === "Leste" ? 1 : a.localeCompare(b)));
    const cor = (s) => (s === "Leste" ? "var(--serie-leste)" : s === "Interior" ? "var(--serie-interior)" : "var(--azul-claro)");
    let html = `<div class="legenda">${sups.map((s) => `<span><i style="background:${cor(s)}"></i>${esc(s)}</span>`).join("")}</div><div class="barras">`;
    html += lista.map((x) => linhaBarra({
      rotulo: x.k, total: x.t, max, clique: E.dimA + "|" + x.k,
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
    const g = agrupa(L, (r) => r[E.dimB] || "(vazio)");
    const lista = Object.entries(g).map(([k, rs]) => ({ k, rs, t: soma(rs, (r) => r.rfAno) })).sort((a, b) => b.t - a.t);
    const max = Math.max(...lista.map((x) => x.t), 1);
    const sups = [...new Set(E.linhas.map((r) => r.sup))].sort((a, b) => (a === "Leste" ? -1 : b === "Leste" ? 1 : a.localeCompare(b)));
    const cor = (s) => (s === "Leste" ? "var(--serie-leste)" : s === "Interior" ? "var(--serie-interior)" : "var(--azul-claro)");
    let html = `<div class="legenda">${sups.map((s) => `<span><i style="background:${cor(s)}"></i>${esc(s)}</span>`).join("")}</div><div class="barras">`;
    html += lista.map((x) => linhaBarra({
      rotulo: x.k, total: x.t, max, clique: E.dimB + "|" + x.k,
      segs: sups.map((s) => ({ nome: s, v: soma(x.rs.filter((r) => r.sup === s), (r) => r.rfAno), cor: cor(s) })),
    })).join("");
    $("#grafFocal").innerHTML = html + "</div>";
  }

  function motivosAtencao(r) {
    const m = [];
    if (r.rfAno >= LIMITE_ATENCAO && ["nao", ""].includes(norm(r.contratado))) m.push(r.contratado ? "Contratado: Não" : "Contratado: vazio");
    if (E.cadencia && r.rfAno >= LIMITE_ATENCAO && r.h2 / r.rfAno > 0.8) m.push(fmtPct.format(r.h2 / r.rfAno) + " no 2º sem.");
    return m;
  }
  function renderAtencao(L) {
    const itens = L.map((r) => ({ r, m: motivosAtencao(r) })).filter((x) => x.m.length).sort((a, b) => b.r.rfAno - a.r.rfAno);
    if (!itens.length) { $("#listaAtencao").innerHTML = `<p class="nota">Nenhum projeto nesse critério com os filtros atuais.</p>`; return; }
    $("#listaAtencao").innerHTML = `<div class="lista-atencao">` + itens.map(({ r, m }) =>
      `<div class="item-atencao" data-abrir="${esc(r.id)}">
        <div><span class="selo ${r.sup === "Leste" ? "leste" : "interior"}">${esc(r.sup)}</span> <b>${esc(r.sac)}</b> · <span class="num">${fmtMi(r.rfAno)}</span></div>
        <div>${esc(descLinha(r))}</div>
        <div class="motivos">${m.map((x) => `<span class="selo parcial">${esc(x)}</span>`).join("")}</div>
      </div>`).join("") + `</div>`;
  }

  // ---------- Tabela ----------
  // [chave de ordenação, título, tipo, largura]. Tipo: t texto, n número, s situação.
  // As colunas seguem o formato da planilha (RF com trimestre/semestre, ou um ano por coluna).
  const NOME_COL = { sup: "Superintendência / Bloco", sac: "Projeto (SAC e descrição)", resp: "Responsabilidade PEP", prior: "Prioritário", rfTri: "RF tri", rfSem: "RF 1º sem", h2: "RF 2º sem", projEng: "Projeto de engenharia", desap: "Desapropriação" };
  function colTab() {
    const t = E.temCol;
    const cols = [["sup", "Sup. / Bloco", "t", "66px"], ["sac", t.has("descSup") ? "Descrição Sup." : "Projeto", "t", ""], [E.dimA, NOME_DIM[E.dimA], "t", "96px"],
      ["resp", "Resp. PEP", "t", "76px"], [E.dimB, NOME_DIM[E.dimB] === "Cesta do projeto" ? "Cesta" : NOME_DIM[E.dimB], "t", "88px"]];
    if (t.has("prior")) cols.push(["prior", "Prior.", "t", "54px"]);
    cols.push(["rfAno", "RF ANO", "n", "80px"]);
    if (E.cadencia) cols.push(["rfTri", "RF tri", "n", "74px"], ["rfSem", "RF 1º sem", "n", "78px"], ["h2", "RF 2º sem", "n", "78px"]);
    else for (const y of E.anos.slice(1)) cols.push(["a" + y, String(y), "n", "74px"]);
    cols.push(["contratado", "Contratado", "s", "90px"], ["projEng", "Proj. eng.", "s", "64px"], ["desap", "Desapr.", "s", "62px"], ["lic", "Licenças", "s", "62px"]);
    // Opcionais (desmarcadas no início; ligam pelo botão "Colunas")
    const op = [];
    if (E.anos.length > 1) op.push(["total", "Total " + faixaAnos(), "n", "86px"]);
    const OPC = { unidade: ["Unidade", "110px"], tipoProj: ["Tipo de projeto", "110px"], macro: [E.nomeCol.macro || "Tipo Macro", "90px"], cesta: ["Cesta do projeto", "110px"], pep: ["PEP", "96px"] };
    for (const [k, [n, w]] of Object.entries(OPC)) if (t.has(k) && !cols.some((c) => c[0] === k)) op.push([k, n, "t", w]);
    return { cols: cols.concat(op), opcionais: op.map((c) => c[0]) };
  }
  const CHAVE_COLS = ESCOPO + "__colunas_rf_v2";
  let prefCols;
  try { prefCols = JSON.parse(localStorage.getItem(CHAVE_COLS) || "null"); } catch (e) { prefCols = null; }
  if (!prefCols || !Array.isArray(prefCols.ocultas) || !Array.isArray(prefCols.extras)) prefCols = { ocultas: [], extras: [] };
  const colVisivel = (k, opcionais) => k === "sac" || (opcionais.includes(k) ? prefCols.extras.includes(k) : !prefCols.ocultas.includes(k));
  const colsAtivas = () => { const { cols, opcionais } = colTab(); return cols.filter((c) => colVisivel(c[0], opcionais)); };
  const tipoCol = (k) => (colTab().cols.find((c) => c[0] === k) || [])[2];

  function montaColunasRF() {
    const painel = $("#colunasRF .multi-painel");
    const { cols, opcionais } = colTab();
    painel.innerHTML = cols.map(([k, n]) => {
      const nome = k === "rfAno" ? "RF " + (E.ano || "ANO") : k === "sac" && E.temCol.has("descSup") ? "Descrição Sup. (e SAC)" : NOME_COL[k] || n;
      const fixa = k === "sac";
      return `<label class="multi-op"${fixa ? ' title="Sempre visível"' : ""}><input type="checkbox" data-col-rf value="${k}"${colVisivel(k, opcionais) ? " checked" : ""}${fixa ? " disabled" : ""}> ${esc(nome)}</label>`;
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
    const tipo = tipoCol(col);
    const chave = (r) => (col === "sup" ? r.sup + "|" + r.bloco : col === "sac" && E.temCol.has("descSup") ? descLinha(r) + "|" + r.sac : r[col]);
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
      const cels = COLS.map(([k, , t]) => {
        if (k === "sup") return `<td>${seloSup(r)}<div class="sub">${esc(blocoCurto(r.bloco))}</div></td>`;
        if (k === "sac") return `<td class="proj"><b>${esc(r.sac)}</b> ${reg ? reg.chip(r.chaveAcomp, mesHoje()) : ""}<div>${esc(descLinha(r))}</div></td>`;
        if (k === "focal") return `<td title="${esc(r.focal)}">${esc(nomeCurto(r.focal))}</td>`;
        if (k === "prior") return `<td>${/^grp/i.test(r.prior) ? `<span class="selo prior">${esc(r.prior)}</span>` : esc(r.prior)}</td>`;
        if (t === "n") return `<td class="num${r[k] < -0.5 ? " neg" : ""}" title="${esc(fmtBRL.format(r[k]))}">${fmtNum.format(r[k])}</td>`;
        if (t === "s") return `<td>${selo(r[k])}${r.alterado && r.alterado[k] ? `<span class="marca-alt" title="Alterado no painel. Na planilha: ${esc(r.planilha[k] || "vazio")}">●</span>` : ""}</td>`;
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
  function abrirModal(id, manterFoco) {
    const r = E.linhas.find((x) => x.id === id);
    if (!r) return;
    E.aberto = r.id;
    const ac = acompDe(r);
    const a = ac.a || {};
    const t = E.temCol;
    const meta = a.atualizado ? "Última atualização: " + new Date(a.atualizado).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "";
    const campo = (rot, v) => `<div class="m-campo"><span>${esc(rot)}</span><b>${esc(v || "—")}</b></div>`;
    const valor = (rot, v, sub) => `<div class="m-valor"><span>${esc(rot)}</span><b class="num">${fmtBRL.format(v)}</b>${sub ? `<em>${esc(sub)}</em>` : ""}</div>`;
    $("#modalCaixa").innerHTML = `
      <div class="m-topo">
        <div>${seloSup(r)} <span class="m-sac">${esc(r.sac)}</span> ${/^grp/i.test(r.prior) ? `<span class="selo prior">${esc(r.prior)}</span>` : ""}
          <h2 id="modalTitulo">${esc(descLinha(r))}</h2>${r.descSup && r.desc && norm(r.descSup) !== norm(r.desc) ? `<div class="m-subtitulo">${esc(r.desc)}</div>` : ""}</div>
        <button type="button" class="m-fechar" data-fechar aria-label="Fechar">✕</button>
      </div>
      <div class="m-valores">
        ${valor("RF " + E.ano, r.rfAno)}
        ${E.cadencia ? valor("RF 1º trimestre", r.rfTri, pct(r.rfTri, r.rfAno) + " do ano") +
          valor("RF 1º semestre", r.rfSem, pct(r.rfSem, r.rfAno) + " do ano") +
          valor("RF 2º semestre", r.h2, pct(r.h2, r.rfAno) + " do ano")
        : E.anos.slice(1).map((y) => valor(String(y), r["a" + y])).join("") + (E.anos.length > 1 ? valor("Total " + faixaAnos(), r.total) : "")}
      </div>
      <div class="m-prontidao">${PRONTIDAO.map(([k, n]) => campoSituacao(r, k, n)).join("")}</div>
      <div class="m-campos">
        ${[["bloco", "Bloco"], ["unidade", "Unidade"], ["projeto", "Projeto"], ["pep", "PEP"], ["focal", "Ponto focal"], ["tipoProj", "Tipo de projeto"],
          ["macro", E.nomeCol.macro || "Tipo macro"], ["aegea", "Tipo AEGEA"], ["cesta", "Cesta do projeto"], ["resp", "Responsabilidade PEP"],
          ["grupo", "Grupo classificação"], ["categoria", "Categoria"]].filter(([k]) => t.has(k)).map(([k, n]) => campo(n, r[k])).join("")}
      </div>
      <h4>Registros de acompanhamento</h4>
      ${regResumo(r)}
      ${ac.antigoDoSac ? `<div class="nota-legado">${ac.antigoDoSac.descAntiga ? `Comentário gravado antes para “${esc(ac.antigoDoSac.descAntiga)}” (essa descrição não está mais na planilha):` : `Comentário gravado antes para o SAC ${esc(r.sac)} inteiro (sem dizer a linha):`}
        <q>${esc(ac.antigoDoSac.texto)}</q></div>` : ""}
      <div class="m-rodape">
        <span class="nota">Status do mês: “Em andamento” se houver registro em ${esc(mesAbrevPt(mesHoje()))}; no mês seguinte volta a “Pendente”.</span>
        <span><button class="btn-limpar" type="button" data-fechar>Fechar</button>
        <button class="btn-sec" type="button" data-registro="${esc(r.id)}">📝 Registrar / ver histórico</button></span>
      </div>`;
    $("#modal").hidden = false;
    document.body.classList.add("modal-aberto");
    if (!manterFoco) { const b = $("#modalCaixa [data-registro]"); if (b) b.focus(); }
  }
  const MESES_PT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const mesAbrevPt = (ym) => MESES_PT[+ym.slice(5, 7) - 1] + "/" + ym.slice(0, 4);
  function regResumo(r) {
    if (!reg) return "";
    const h = reg.hist(r.chaveAcomp), u = h[h.length - 1];
    return `<div class="m-reg">${reg.chip(r.chaveAcomp, mesHoje())}
      <span>${u ? `${h.length} registro${h.length === 1 ? "" : "s"} · último em ${esc(reg.dataHora(u.em))}${u.cat ? " · " + esc(u.cat) : ""}<q>${esc(u.txt)}</q>` : "Nenhum registro ainda."}</span></div>`;
  }
  function abrirRegistro(id) {
    const r = E.linhas.find((x) => x.id === id);
    if (!r || !reg) return;
    reg.abrir($("#dlgRegistro"), {
      id: r.chaveAcomp, titulo: r.sac + " · " + descLinha(r), grupo: r.sup || "", valor: r.rfAno,
      subtitulo: `${esc(r.sup || "")} · ${esc(r.bloco || "")} · RF ${esc(E.ano)} <b>${esc(fmtBRL.format(r.rfAno))}</b>`,
    }, mesHoje(), () => { renderTabela(); if (E.aberto === id) abrirModal(id, true); });
  }
  function campoSituacao(r, k, nome) {
    const atual = r[k] || "";
    const base = OPCOES_SITUACAO[k] || [];
    // Mantém na lista o valor que veio da planilha, mesmo que não esteja entre as opções (ex.: Parcial, vazio).
    const extras = [r.planilha ? r.planilha[k] || "" : "", atual].filter((v, i, a) => a.indexOf(v) === i && !base.includes(v));
    const ops = base.concat(extras);
    const alterado = r.alterado && r.alterado[k];
    return `<div class="m-sit">
      <span>${esc(nome)}</span>
      <select class="sel-situacao ${classeStatus(atual)}" data-situacao="${k}" data-linha="${esc(r.id)}">
        ${ops.map((v) => `<option value="${esc(v)}"${v === atual ? " selected" : ""}>${esc(v || "(vazio)")}</option>`).join("")}
      </select>
      ${alterado ? `<em>Planilha: ${esc(r.planilha[k] || "vazio")} · <button type="button" class="link-volta" data-volta-sit="${k}" data-linha="${esc(r.id)}">voltar ao da planilha</button></em>` : ""}
    </div>`;
  }

  async function salvarSituacao(id, campo, valor) {
    const r = E.linhas.find((x) => x.id === id);
    if (!r) return;
    const chave = PREFIXO_SIT + r.chaveLinha;
    const agora = new Date().toISOString();
    const daPlanilha = valor === (r.planilha[campo] || "");
    const altera = (d) => {
      juntaAcomp(d, E.acompMigrar);
      // Se a situação vinha de uma descrição antiga (SAC com uma linha só), passa para a descrição atual.
      const orf = !d[chave] && unicaDoSac(r) ? orfas(r, PREFIXO_SIT)[0] : null;
      const e = Object.assign({}, d[chave] || {});
      if (orf) {
        for (const [k] of PRONTIDAO) if (Object.prototype.hasOwnProperty.call(orf, k)) e[k] = orf[k];
        for (const k of Object.keys(d)) if (k.startsWith(PREFIXO_SIT + r.chave + " | ") && k !== chave) delete d[k];
      }
      if (daPlanilha) delete e[campo]; else e[campo] = valor;
      delete e.atualizado; delete e.sac; delete e.descricao;
      if (!Object.keys(e).length) { delete d[chave]; return; }
      d[chave] = Object.assign(e, { atualizado: agora, sac: r.sac, descricao: r.descSup || r.desc });
    };
    const ok = await gravaAcomp(altera, (daPlanilha ? NOME_SIT[campo] + " voltou ao valor da planilha" : NOME_SIT[campo] + " alterado para “" + (valor || "vazio") + "”") + ".");
    if (!ok) return;
    aplicaSituacao();
    render();
    if (!$("#modal").hidden) {
      abrirModal(id, true);
    }
  }
  const NOME_SIT = Object.fromEntries(PRONTIDAO);

  function fecharModal() {
    $("#modal").hidden = true;
    document.body.classList.remove("modal-aberto");
    E.aberto = null;
  }
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && !$("#modal").hidden && !$("#dlgRegistro").open) fecharModal(); });

  // Grava no arquivo de acompanhamento da pasta (ou no navegador, sem pasta). Devolve true se gravou.
  async function gravaAcomp(altera, texto) {
    try {
      if (pasta && pasta.handleAtual) {
        E.acomp = await pasta.atualizarJson(E.caminhoAcomp || ARQ_ACOMP, altera);
        E.acompMigrar = {};
        aviso((texto ? texto + " " : "Acompanhamento gravado. ") + "Arquivo: “" + (E.pastaAcomp || E.pastaNome) + "/" + ARQ_ACOMP + "”.");
      } else {
        const d = acompLocal();
        altera(d);
        localStorage.setItem(CHAVE_LOCAL, JSON.stringify(d));
        E.acomp = d;
        aviso((texto ? texto + " " : "Acompanhamento salvo. ") + "Ficou só neste navegador; conecte a pasta para compartilhar.", false);
      }
      return true;
    } catch (e) {
      aviso("Não foi possível gravar: " + (e.message || e), true);
      return false;
    }
  }

  function exportaCsv() {
    const L = filtradas();
    const t = E.temCol;
    const base = [["sup", "Superintendência"], ["bloco", "Bloco"], ["unidade", "Unidade"], ["projeto", "Projeto"], ["sac", "Projeto SAC"], ["pep", "PEP"],
      ["desc", "Descrição"], ["descSup", "Descrição Sup"], ["tipoProj", "Tipo de Projeto"], ["macro", E.nomeCol.macro || "Tipo Macro"], ["aegea", "Tipo AEGEA"], ["cesta", "Cesta Projeto"],
      ["resp", "Responsabilidade PEP"], ["focal", "Ponto Focal"], ["prior", "Prioritário"]].filter(([k]) => k === "sup" || t.has(k));
    const valores = E.cadencia
      ? [["rfAno", "RF " + E.ano], ["rfTri", "RF Tri"], ["rfSem", "RF 1 Sem."], ["h2", "RF 2º Sem."]]
      : E.anos.map((y) => ["a" + y, String(y)]).concat(E.anos.length > 1 ? [["total", "Total " + faixaAnos()]] : []);
    const cols = base.concat(valores, [["contratado", "Contratado"], ["projEng", "Projeto Engenharia"], ["desap", "Desapropriação"], ["lic", "Licenças"]],
      t.has("obs") ? [["obs", "Observações"]] : []);
    const q = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    const linhas = [cols.map((c) => q(c[1])).join(";"), "Status " + mesAbrevPt(mesHoje()), "Etapa", "Último registro", "Histórico"].join(";");
    const corpo = L.map((r) => cols.map(([k]) => (typeof r[k] === "number" ? r[k].toFixed(2).replace(".", ",") : q(r[k])))
      .concat((reg ? reg.colunasExcel(r.chaveAcomp, mesHoje()) : ["", "", "", ""]).map(q)).join(";"));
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
    const ks = ev.target.dataset && ev.target.dataset.situacao;
    if (ks) { salvarSituacao(ev.target.dataset.linha, ks, ev.target.value); return; }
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
    const { opcionais } = colTab();
    const k = ev.target.value, on = ev.target.checked;
    const tira = (lista) => lista.filter((x) => x !== k);
    if (opcionais.includes(k)) prefCols.extras = on ? tira(prefCols.extras).concat(k) : tira(prefCols.extras);
    else prefCols.ocultas = on ? tira(prefCols.ocultas) : tira(prefCols.ocultas).concat(k);
    try { localStorage.setItem(CHAVE_COLS, JSON.stringify(prefCols)); } catch (e) { /* ok */ }
    renderTabela();
  });
  $("#colunasRF").addEventListener("click", (ev) => {
    if (!ev.target.closest("[data-col-rf-padrao]")) return;
    prefCols = { ocultas: [], extras: [] };
    try { localStorage.setItem(CHAVE_COLS, JSON.stringify(prefCols)); } catch (e) { /* ok */ }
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
    const vs = ev.target.closest("[data-volta-sit]");
    if (vs) { const r = E.linhas.find((x) => x.id === vs.dataset.linha); if (r) salvarSituacao(r.id, vs.dataset.voltaSit, r.planilha[vs.dataset.voltaSit] || ""); return; }
    const rg = ev.target.closest("[data-registro]");
    if (rg) { abrirRegistro(rg.dataset.registro); return; }
    const th = ev.target.closest("#tabela th[data-ordem]");
    if (th) {
      const k = th.dataset.ordem;
      E.ordem = { col: k, dir: E.ordem.col === k ? -E.ordem.dir : (tipoCol(k) === "n" ? -1 : 1) };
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
  $("#selArquivo").addEventListener("change", async (ev) => {
    const it = E.arquivos[+ev.target.value];
    if (!it) return;
    defineLocalAcomp(it);
    await carregaDaPasta(it);
    await carregaAcompanhamento();
  });
  $("#inpArquivo").addEventListener("change", async (ev) => {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    if (window.AbasPainel && window.AbasPainel.ativa() !== "capex") {
      await window.AbasPainel.abrirArquivo(f);
      ev.target.value = "";
      return;
    }
    try {
      const buf = await f.arrayBuffer();
      aplicaBase(lerPlanilha(buf, f.name), { tipo: "arquivo", nome: f.name, modificado: new Date(f.lastModified) }, buf);
      if (!(pasta && pasta.handleAtual)) carregaAcompanhamento();
    } catch (e) { aviso("Erro ao ler a planilha: " + (e.message || e), true); }
    ev.target.value = "";
  });

  // ---------- Início ----------
  if (pasta && !pasta.suportado) $("#btnAlt").hidden = false;
  const embutida = window.CapexPacote && window.CapexPacote.base("capex");
  if (embutida) {
    try {
      aplicaBase(lerPlanilha(embutida.buffer, embutida.origem.nome), embutida.origem, embutida.buffer);
      carregaAcompanhamento();
    } catch (e) { aviso("Erro na planilha embutida: " + (e.message || e), true); }
  } else if (window.CAPEX_EMBUTIDO) {
    const emb = window.CAPEX_EMBUTIDO;
    try {
      const base = converterMatriz(emb.matriz, emb.iCab || 0);
      aplicaBase(base, { tipo: "embutido", nome: emb.nome, modificado: emb.modificado ? new Date(emb.modificado) : null });
      carregaAcompanhamento();
    } catch (e) { aviso("Erro na cópia embutida: " + e.message, true); }
  }
  if (pasta) pasta.reconectarAoAbrir(aoConectar, "#btnPasta");

  function carregaBuffer(buf, origem) {
    aplicaBase(lerPlanilha(buf, origem.nome), origem, buf);
  }
  window.PainelCapex = { E, reg, lerPlanilha, converterMatriz, carregaBuffer, recarregaAcomp: carregaAcompanhamento, versao: VERSAO };
})();
