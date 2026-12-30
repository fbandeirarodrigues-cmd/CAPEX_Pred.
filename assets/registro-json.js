/*
 * registro-json.js — registro de informações (tratativas, acompanhamentos, ocorrências) num JSON da pasta conectada.
 * Mesmo modelo das tratativas do painel DRE_ARREC (One Page). Depende de pasta-conectada.js (skill conectar-pasta).
 * Adaptado no painel CAPEX: "arquivo" pode ser uma função (caminho depende da pasta da planilha) e
 * "migrar" devolve registros vindos do acompanhamento antigo, juntados sem duplicar (pela data e hora).
 *
 * Arquivo (um objeto por chave):
 *   { "<id>": { "nome": "...", "grupo": "...", "hist": [ { "em": "ISO", "cat": "...", "txt": "...", "valor": 123.45 } ] } }
 *   - id: o identificador do item (ligação, matrícula, contrato, OS...) como texto.
 *   - hist só cresce (nunca apaga nem edita); "em" (data e hora ISO) é a identidade de cada registro.
 *   - cat: categoria escolhida nos botões (ex.: plano de ação). valor: número opcional gravado no momento (ex.: débito).
 *
 * Uso:
 *   const reg = criaRegistro({ pasta: () => minhaPasta, arquivo: "Registros JSON/tratativas_x.json",
 *     categorias: ["Contato", "Visita", "Corte", "Acordo", "Previsão"] });
 *   await reg.carregar();
 *   reg.status(id, "2026-12")  -> "Em andamento" | "Pendente"
 *   reg.abrir(dialogEl, { id, titulo, subtitulo, grupo, valor }, "2026-12", () => redesenhar());
 */
(function (g) {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const p2 = (n) => String(n).padStart(2, "0");
  const dataHora = (iso) => { const d = new Date(iso); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const mesLocal = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}`; };
  const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const mesAbrev = (ym) => `${MESES[+ym.slice(5, 7) - 1]}./${ym.slice(2, 4)}`;

  function criaRegistro(op) {
    const o = Object.assign({
      pasta: () => null,              // instância de criaPastaConectada (com pastaAtual)
      arquivo: "Registros JSON/registros.json",
      antigos: [],                    // caminhos antigos: lidos e juntados (migram na próxima gravação)
      categorias: [],                 // botões de categoria; [] = sem categoria
      rotuloCategoria: "Plano de ação",
      exigeCategoria: true,
      placeholder: "Ex.: liguei para o financeiro, prometeram pagar até 15/12.",
      rotuloValor: "débito",
      formataValor: (v) => "R$ " + Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      embutido: () => null,           // HTML independente: devolve a cópia gravada no arquivo (somente leitura)
      migrar: () => null,             // registros vindos de outro formato (juntados na leitura e na próxima gravação)
    }, op || {});
    const arq = () => (typeof o.arquivo === "function" ? o.arquivo() : o.arquivo);

    let D = {}, lido = false, ANT = null;
    const somenteLeitura = () => !!o.embutido();
    const pastaOk = () => { const P = o.pasta(); return !somenteLeitura() && P && P.pastaAtual ? P : null; };

    // junta "de" em "d" sem repetir registros (pela data e hora)
    function junta(d, de) {
      for (const [id, x] of Object.entries(de || {})) {
        if (!x || !Array.isArray(x.hist)) continue;
        const alvo = d[id] || (d[id] = { nome: x.nome || "", grupo: x.grupo || "", hist: [] });
        const tem = new Set((alvo.hist || (alvo.hist = [])).map((r) => r.em));
        x.hist.forEach((r) => { if (!tem.has(r.em)) alvo.hist.push(r); });
        alvo.hist.sort((a, b) => String(a.em).localeCompare(String(b.em)));
      }
      return d;
    }

    async function carregar() {
      const E = o.embutido();
      if (E) { D = E; lido = true; return D; }
      const P = pastaOk(); if (!P) return null;
      try {
        const ant = {};
        for (const a of o.antigos) junta(ant, await P.lerJson(a));
        ANT = Object.keys(ant).length ? ant : null;
        D = junta(junta((await P.lerJson(arq())) || {}, ANT), o.migrar()); lido = true;
      } catch (e) { /* fica o que já estava */ }
      return D;
    }

    const hist = (id) => (D[String(id)] && D[String(id)].hist) || [];
    const doMes = (id, ym) => hist(id).filter((r) => !ym || mesLocal(r.em) === ym);
    const ultimo = (id) => { const h = hist(id); return h.length ? h[h.length - 1] : null; };
    // status do mês em análise: só conta registro feito nesse mês
    const status = (id, ym) => (doMes(id, ym).length ? "Em andamento" : "Pendente");
    const categoriaMes = (id, ym) => { const h = doMes(id, ym); for (let i = h.length - 1; i >= 0; i--) if (h[i].cat) return h[i].cat; return ""; };

    async function registrar(id, info, r) {
      const P = pastaOk(); if (!P) throw new Error("Conecte a pasta para registrar.");
      const novo = await P.atualizarJson(arq(), (d) => {
        if (ANT) junta(d, ANT);
        junta(d, o.migrar());
        const k = String(id);
        d[k] = d[k] || { nome: info.nome || "", grupo: info.grupo || "", hist: [] };
        const reg = { em: new Date().toISOString(), txt: r.txt };
        if (r.cat) reg.cat = r.cat;
        if (r.valor != null) reg.valor = Math.round(r.valor * 100) / 100;
        d[k].hist.push(reg);
      });
      if (!novo) throw new Error("Não foi possível gravar na pasta.");
      D = novo; lido = true; ANT = null;
      return D;
    }

    // chip do status (para a linha da lista)
    function chip(id, ym) {
      if (somenteLeitura() && !lido) return "";
      const h = hist(id), hm = doMes(id, ym), c = hm.length ? categoriaMes(id, ym) : "";
      const dica = !h.length ? "Nenhum registro" : `${hm.length} registro${hm.length === 1 ? "" : "s"} em ${ym ? mesAbrev(ym) : "todos os meses"} · ${h.length} no histórico`;
      return hm.length ? `<span class="rj-chip em" title="${esc(dica)}">${c ? `<b>${esc(c)}</b><i></i>` : ""}Em andamento</span>` : `<span class="rj-chip pend" title="${esc(dica)}">Pendente</span>`;
    }

    // colunas para o Excel: status, categoria, data do último registro, histórico completo (mais novo primeiro)
    function colunasExcel(id, ym) {
      const h = hist(id); if (!h.length) return ["Pendente", "", "", ""];
      const em = doMes(id, ym).length;
      return [em ? "Em andamento" : "Pendente", em ? categoriaMes(id, ym) : "", dataHora(h[h.length - 1].em),
        h.slice().reverse().map((r) => `${dataHora(r.em)} – ${r.cat ? "[" + r.cat + "] " : ""}${r.txt}`).join("\n")];
    }

    // popup: cabeçalho, categoria, texto, salvar, histórico (os do mês em laranja)
    function abrir(dlg, item, ym, aoSalvar) {
      if (!dlg) return;
      const desenha = (msg, txtAtual, catAtual) => {
        const h = hist(item.id).slice().reverse(), ro = somenteLeitura(), P = pastaOk();
        dlg.innerHTML = `<div class="rj-c">
          <div class="rj-t"><div><h2>${esc(item.titulo || item.id)}</h2>${item.subtitulo ? `<p>${item.subtitulo}</p>` : ""}</div>
            <div class="rj-b">${chip(item.id, ym)}<button type="button" class="rj-x" data-acao="fechar" aria-label="Fechar">✕</button></div></div>
          <div class="rj-s">
          ${ro ? `<p class="rj-ro">🔒 Somente leitura: cópia dos registros do momento em que este arquivo foi gerado.</p>` : `
            ${o.categorias.length ? `<div class="rj-cats"><span>${esc(o.rotuloCategoria)}</span>${o.categorias.map((c) => `<button type="button" class="rj-cat${c === catAtual ? " sel" : ""}" data-cat="${esc(c)}" role="radio" aria-checked="${c === catAtual}">${esc(c)}</button>`).join("")}</div>` : ""}
            <label class="rj-l">Novo registro<textarea rows="4" placeholder="${esc(o.placeholder)}">${esc(txtAtual || "")}</textarea></label>
            <div class="rj-a"><button type="button" class="rj-salvar" data-acao="salvar" ${P ? "" : "disabled"}>Salvar</button>
              <span class="rj-msg${msg && msg.erro ? " erro" : ""}">${msg ? esc(msg.txt) : P ? "" : "Conecte a pasta para registrar."}</span></div>`}
            <h3>Histórico (todos os meses)</h3>
            ${ym ? `<p class="rj-nota">O status de ${esc(mesAbrev(ym))} considera só os registros desse mês (em laranja).</p>` : ""}
            ${h.length ? `<ol class="rj-h">${h.map((r) => `<li class="${ym && mesLocal(r.em) === ym ? "mes" : ""}"><time>${dataHora(r.em)}</time>${r.cat ? `<span class="rj-hc">${esc(r.cat)}</span>` : ""}${r.valor != null ? `<small>${esc(o.rotuloValor)} ${esc(o.formataValor(r.valor))}</small>` : ""}<p>${esc(r.txt)}</p></li>`).join("")}</ol>` : `<p class="rj-vazio">Nenhum registro ainda.</p>`}
          </div>
          <p class="rj-r">${ro ? "" : `Os registros ficam no arquivo "${esc(arq())}" da pasta conectada.`}</p></div>`;
      };
      desenha();
      dlg.onclick = async (e) => {
        if (e.target === dlg) { dlg.close(); return; }
        const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.acao === "fechar") { dlg.close(); return; }
        if (b.dataset.cat != null) { dlg.querySelectorAll(".rj-cat").forEach((x) => { const s = x === b; x.classList.toggle("sel", s); x.setAttribute("aria-checked", s); }); return; }
        if (b.dataset.acao !== "salvar") return;
        const txt = (dlg.querySelector("textarea").value || "").trim(), sel = dlg.querySelector(".rj-cat.sel"), cat = sel ? sel.dataset.cat : "";
        if (o.categorias.length && o.exigeCategoria && !cat) return desenha({ txt: `Escolha uma opção em "${o.rotuloCategoria}" antes de salvar.`, erro: true }, txt, cat);
        if (!txt) return desenha({ txt: "Escreva o registro antes de salvar.", erro: true }, txt, cat);
        b.disabled = true;
        try {
          await registrar(item.id, { nome: item.titulo, grupo: item.grupo }, { cat, txt, valor: item.valor });
          desenha({ txt: "Registro salvo." });
          if (aoSalvar) aoSalvar();
        } catch (err) { desenha({ txt: "Erro ao gravar: " + (err && err.message ? err.message : err), erro: true }, txt, cat); }
      };
      if (!dlg.open) dlg.showModal();
    }

    return { carregar, hist, doMes, ultimo, status, categoriaMes, registrar, chip, colunasExcel, abrir,
      exportar: () => D, somenteLeitura, mesLocal, dataHora };
  }

  g.criaRegistro = criaRegistro;
})(typeof window !== "undefined" ? window : globalThis);
