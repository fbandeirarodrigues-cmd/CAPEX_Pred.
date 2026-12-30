/*
 * Gerador de HTML para compartilhar (atualizador de bases).
 *
 * Gera um arquivo .html único, que abre sem internet e sem a pasta do OneDrive,
 * com as planilhas carregadas no painel e o acompanhamento guardados dentro dele.
 *
 * Regras (mesma lógica do gerador do Dashboard CAPEX V6):
 * - O arquivo NÃO é feito a partir da tela (nada de outerHTML/cloneNode).
 *   Ele é montado a partir do código-fonte original: no site, os arquivos do próprio site;
 *   numa cópia já gerada, o modelo guardado dentro dela.
 * - Só os dados mudam: as planilhas (bytes originais do .xlsx) e o acompanhamento.
 * - O gerador vai junto, então a cópia pode ser atualizada e gerada de novo.
 *
 * Os dados ficam só no arquivo baixado. Nada é enviado para a internet.
 */
(function () {
  "use strict";

  const $ = (s, el) => (el || document).querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtData = (d) => (d ? new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "");

  // ---------- Pacote embutido (só existe numa cópia gerada) ----------
  function leJson(id) {
    const el = document.getElementById(id);
    if (!el) return null;
    try { return JSON.parse(el.textContent); } catch (e) { console.error("Pacote embutido ilegível:", e); return null; }
  }
  function b64ParaBuffer(b64) {
    const bin = atob(b64);
    const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  function bufferParaB64(buf) {
    const u = new Uint8Array(buf);
    let s = "";
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }

  const PACOTE = leJson("capexPacote");
  const MODELO_GUARDADO = leJson("capexModelo");

  // painel.js e abas.js leem as bases daqui ao abrir.
  window.CapexPacote = {
    gerado: PACOTE ? PACOTE.gerado : null,
    acomp: PACOTE && PACOTE.acomp ? PACOTE.acomp : null,
    registros: PACOTE && PACOTE.registros ? PACOTE.registros : null,
    base(id) {
      const b = PACOTE && PACOTE.bases && PACOTE.bases[id];
      if (!b) return null;
      return { buffer: b64ParaBuffer(b.b64), origem: { tipo: "embutido", nome: b.nome, modificado: b.modificado ? new Date(b.modificado) : null } };
    },
  };

  // ---------- Bases do painel ----------
  const BASES = [
    { id: "capex", nome: "Projetos RF 2027", dica: "Capex_Ano_2027…xlsx" },
    { id: "saldo", nome: "Saldo", dica: "Saldo.xlsx" },
    { id: "compromisso", nome: "Compromisso", dica: "COMPROMISSO.xlsx" },
    { id: "caop", nome: "CAPEX · Orçado × Realizado", dica: "CAPEX_CAOP.xlsx" },
    { id: "pep", nome: "Nível de PEP", dica: "PEP.xlsx" },
  ];
  const novas = {}; // id -> { buffer, origem, linhas }

  function atual(id) {
    if (id === "capex") {
      const P = window.PainelCapex;
      return P && P.E.buffer ? { buffer: P.E.buffer, origem: P.E.origem, linhas: P.E.linhas.length } : null;
    }
    const A = window.AbasPainel;
    const e = A && A.EST[id];
    return e && e.buffer ? { buffer: e.buffer, origem: e.origem, linhas: e.base ? e.base.linhas.length : 0 } : null;
  }

  // Lê a planilha só para conferir, sem mexer no painel.
  function confere(id, buffer, nome) {
    if (id === "capex") return window.PainelCapex.lerPlanilha(buffer, nome).linhas.length;
    const A = window.AbasPainel;
    if (!window.planilhaCompleta(buffer)) throw new Error("O arquivo parece incompleto.");
    const V = A.VISOES[id], t = A.lerTabela(buffer, null, V);
    // Confere se é a planilha certa: as colunas que a aba usa precisam estar lá.
    const usadas = [...new Set([...(V.filtros || []), ...(V.colunas || []), ...(V.grupos || [])])];
    const achadas = usadas.filter((c) => t.idx[c] != null);
    if (achadas.length < Math.ceil(usadas.length * 0.6)) {
      throw new Error("não parece a planilha de " + V.nome + ". Faltam colunas como " + usadas.filter((c) => t.idx[c] == null).slice(0, 3).join(", ") + ".");
    }
    return t.linhas.length;
  }

  async function aplica(id, b) {
    if (id === "capex") window.PainelCapex.carregaBuffer(b.buffer, b.origem);
    else await window.AbasPainel.carregaBuffer(id, b.buffer, b.origem);
  }

  // ---------- Janela ----------
  const btn = document.createElement("button");
  btn.id = "btnGerador";
  btn.type = "button";
  btn.className = "btn-topo";
  btn.title = "Gera um arquivo HTML único, com as planilhas dentro, para mandar a quem não tem a pasta";
  btn.textContent = "📦 Gerar HTML";
  const acoes = $(".topo-acoes");
  if (acoes) acoes.insertBefore(btn, $(".versao", acoes));

  const janela = document.createElement("div");
  janela.id = "modalGerador";
  janela.className = "modal";
  janela.hidden = true;
  janela.innerHTML = `<div class="modal-caixa gerador-caixa" role="dialog" aria-modal="true" aria-labelledby="geradorTitulo"></div>`;
  document.body.appendChild(janela);
  const caixa = janela.firstElementChild;

  function linhaBase(B) {
    const n = novas[B.id], a = atual(B.id);
    let st, cls = "";
    if (n && n.erro) { st = "Não reconhecida: " + n.erro; cls = "erro"; }
    else if (n) { st = "Nova: " + n.origem.nome + " · " + n.linhas.toLocaleString("pt-BR") + " linhas. Clique em “Aplicar no painel” ou gere o HTML."; cls = "ok"; }
    else if (a) st = (a.origem && a.origem.tipo === "embutido" ? "Cópia embutida: " : "Carregada: ") + (a.origem ? a.origem.nome : "") + " · " + a.linhas.toLocaleString("pt-BR") + " linhas" + (a.origem && a.origem.modificado ? " · " + fmtData(a.origem.modificado) : "");
    else { st = "Não carregada. Fica de fora do HTML."; cls = "vazio"; }
    return `<div class="g-base">
      <div><b>${esc(B.nome)}</b><div class="g-status ${cls}">${esc(st)}</div></div>
      <label class="btn-sec g-trocar">Trocar planilha<input type="file" accept=".xlsx,.xls" data-base="${B.id}" hidden></label>
    </div>`;
  }

  function desenha(msg, erro) {
    const P = window.PainelCapex;
    const nReg = P && P.reg ? Object.values(P.reg.exportar() || {}).reduce((t, x) => t + ((x && x.hist) || []).length, 0) : 0;
    const nSit = P ? Object.keys(P.E.acomp || {}).filter((k) => k.startsWith("situacao::")).length : 0;
    const nAcomp = nReg + nSit;
    caixa.innerHTML = `
      <div class="m-topo">
        <div><h2 id="geradorTitulo">Gerar HTML para compartilhar</h2>
          <div class="m-subtitulo">Um arquivo .html único, com as planilhas dentro. Abre no Chrome ou no Edge sem a pasta do OneDrive e sem internet.</div></div>
        <button type="button" class="m-fechar" data-g-fechar aria-label="Fechar">✕</button>
      </div>
      <h4 class="g-h">Bases que vão no arquivo</h4>
      ${BASES.map(linhaBase).join("")}
      <label class="g-opcao"><input type="checkbox" id="gAcomp" ${nAcomp ? "checked" : "disabled"}>
        Incluir os registros de acompanhamento (${nReg.toLocaleString("pt-BR")}) e as situações alteradas (${nSit.toLocaleString("pt-BR")}). Na cópia, os registros ficam somente leitura.</label>
      <div class="g-aviso">⚠ O arquivo leva os dados das planilhas. Mande só para quem pode ver esses dados. Quem receber vê os dados desta data.</div>
      <div class="g-msg ${erro ? "erro" : ""}" ${msg ? "" : "hidden"}>${esc(msg || "")}</div>
      <div class="m-rodape">
        <span class="nota">Para atualizar: troque a planilha acima e gere de novo. O arquivo gerado também tem este botão.</span>
        <span>
          <button type="button" class="btn-limpar" data-g-aplicar ${Object.values(novas).some((n) => !n.erro) ? "" : "disabled"}>Aplicar no painel</button>
          <button type="button" class="btn-sec" data-g-gerar>⬇ Gerar HTML</button>
        </span>
      </div>`;
  }

  function abre() { desenha(); janela.hidden = false; }
  function fecha() { janela.hidden = true; }
  btn.addEventListener("click", abre);
  janela.addEventListener("click", (ev) => {
    if (ev.target === janela || ev.target.closest("[data-g-fechar]")) fecha();
    else if (ev.target.closest("[data-g-aplicar]")) aplicaNovas().then((n) => desenha(n + " base(s) aplicada(s) no painel.", false));
    else if (ev.target.closest("[data-g-gerar]")) gera();
  });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && !janela.hidden) fecha(); });
  janela.addEventListener("change", async (ev) => {
    const inp = ev.target.closest("input[data-base]");
    if (!inp || !inp.files[0]) return;
    const id = inp.dataset.base, f = inp.files[0];
    try {
      const buffer = await f.arrayBuffer();
      const linhas = confere(id, buffer, f.name);
      novas[id] = { buffer, linhas, origem: { tipo: "arquivo", nome: f.name, modificado: new Date(f.lastModified) } };
    } catch (e) {
      novas[id] = { erro: e.message || String(e) };
    }
    desenha();
  });

  async function aplicaNovas() {
    let n = 0;
    for (const [id, b] of Object.entries(novas)) {
      if (b.erro) continue;
      await aplica(id, b);
      delete novas[id];
      n++;
    }
    if (n && window.PainelCapex && window.PainelCapex.recarregaAcomp) await window.PainelCapex.recarregaAcomp();
    return n;
  }

  // ---------- Modelo (código-fonte original) ----------
  const ASSET = /<link rel="stylesheet" href="(assets\/[^"?]+)(?:\?[^"]*)?">|<script src="(assets\/[^"?]+)(?:\?[^"]*)?"><\/script>/g;

  async function pegaModelo() {
    if (MODELO_GUARDADO) {
      // Cópia gerada: o index original fica guardado; cada arquivo fica no próprio bloco, sem alteração desde a geração.
      const arquivos = {};
      document.querySelectorAll("[data-modelo]").forEach((el) => { arquivos[el.dataset.modelo] = el.textContent; });
      return { index: MODELO_GUARDADO.index, arquivos };
    }
    const pega = async (url) => {
      const r = await fetch(new URL(url, location.href), { cache: "no-cache" });
      if (!r.ok) throw new Error("Não consegui ler " + url + " (" + r.status + ").");
      return r.text();
    };
    const index = await pega("index.html");
    const arquivos = {};
    for (const m of index.matchAll(ASSET)) {
      const cam = m[1] || m[2];
      arquivos[cam] = await pega(cam);
    }
    return { index, arquivos };
  }

  // Texto seguro dentro de <script>/<style>.
  const seguroJs = (t) => t.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");
  const seguroJson = (o) => JSON.stringify(o).replace(/</g, "\\u003c");

  function montaHtml(modelo, pacote) {
    const faltam = [];
    let html = modelo.index.replace(ASSET, (tudo, css, js) => {
      const cam = css || js, txt = modelo.arquivos[cam];
      if (txt == null) { faltam.push(cam); return tudo; }
      return css
        ? `<style data-modelo="${cam}">${txt.replace(/<\/style/gi, "<\\/style")}</style>`
        : `<script data-modelo="${cam}">${seguroJs(txt)}</script>`;
    });
    if (faltam.length) throw new Error("Faltam arquivos do modelo: " + faltam.join(", "));
    const dados = `<script type="application/json" id="capexModelo">${seguroJson({ index: modelo.index })}</script>\n`
      + `<script type="application/json" id="capexPacote">${seguroJson(pacote)}</script>\n`;
    const i = html.indexOf("<script data-modelo=");
    if (i < 0) throw new Error("Modelo sem scripts.");
    return html.slice(0, i) + dados + html.slice(i);
  }

  async function gera() {
    const msg = (t, erro) => { const el = $(".g-msg", caixa); el.hidden = false; el.textContent = t; el.classList.toggle("erro", !!erro); };
    try {
      msg("Gerando…", false);
      const comAcomp = $("#gAcomp", caixa).checked;
      if (Object.values(novas).some((n) => !n.erro)) await aplicaNovas();
      const bases = {};
      for (const B of BASES) {
        const a = atual(B.id);
        if (!a) continue;
        bases[B.id] = {
          nome: a.origem ? a.origem.nome : B.dica,
          modificado: a.origem && a.origem.modificado ? new Date(a.origem.modificado).toISOString() : null,
          b64: bufferParaB64(a.buffer),
        };
      }
      if (!Object.keys(bases).length) { msg("Nenhuma base carregada. Conecte a pasta ou troque uma planilha acima.", true); return; }
      const P = window.PainelCapex;
      const pacote = { gerado: new Date().toISOString(), versao: P ? P.versao : "", bases,
        acomp: comAcomp && P ? P.E.acomp : {}, registros: comAcomp && P && P.reg ? P.reg.exportar() : {} };
      const html = montaHtml(await pegaModelo(), pacote);
      const d = new Date(), dd = String(d.getDate()).padStart(2, "0"), mm = String(d.getMonth() + 1).padStart(2, "0");
      const nome = "Painel_CAPEX_" + dd + "." + mm + "." + d.getFullYear() + ".html";
      const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url; a.download = nome;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      desenha("Arquivo “" + nome + "” gerado (" + (html.length / 1048576).toFixed(1).replace(".", ",") + " MB), com " + Object.keys(bases).length + " base(s). Ele está na pasta de downloads.", false);
    } catch (e) {
      console.error(e);
      msg("Não foi possível gerar: " + (e.message || e), true);
    }
  }

  // Faixa de aviso numa cópia gerada.
  if (PACOTE) {
    const f = document.createElement("div");
    f.className = "faixa-copia";
    f.innerHTML = `📦 <b>Cópia gerada em ${esc(fmtData(PACOTE.gerado))}</b> com os dados dessa data. Os registros de acompanhamento são somente leitura. Para atualizar, use “📦 Gerar HTML” › Trocar planilha.`;
    const topo = $(".topo");
    if (topo) topo.after(f);
  }

  window.GeradorCapex = { montaHtml, pegaModelo, abre };
})();
