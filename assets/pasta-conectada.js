/*
 * pasta-conectada.js — botão "📁 Conectar pasta" para sites estáticos (GitHub Pages).
 * Lê uma pasta do PC ou do OneDrive/SharePoint no navegador (File System Access API),
 * lembra a pasta (IndexedDB), reconecta nas próximas visitas e grava ajustes (JSON) na pasta.
 * Nada é enviado a servidor.
 *
 * Uso:
 *   const pasta = criaPastaConectada({ escopo: "meu_site", extensoes: [".xlsx"] });
 *   pasta.aoAvisar = (texto, erro) => { ... };
 *   btn.onclick = async () => { const r = await pasta.escolher(); if (r) processa(r); };
 *   pasta.reconectarAoAbrir(processa, "#btnPasta");
 *   r = { pasta, gravavel, arquivos: [{ nome, arquivo, handle, tamanho, modificado }] }
 */
(function (global) {
  "use strict";

  function criaPastaConectada(opcoes) {
    const op = Object.assign({ escopo: "", extensoes: null, maxNiveis: 6, tempoJanelaMs: 4000 }, opcoes || {});
    if (!op.escopo) throw new Error("criaPastaConectada: informe um 'escopo' próprio do site.");
    const ESC = op.escopo;
    const DB_NOME = ESC + "__pasta_conectada";
    const CHAVE_HANDLE = "pasta";
    const CHAVE_MODO_SEGURO = ESC + "__pasta_modo_seguro";
    const exts = op.extensoes ? op.extensoes.map((e) => e.toLowerCase()) : null;

    const api = {
      suportado: typeof global.showDirectoryPicker === "function",
      aoAvisar: function () {},
      handleAtual: null,
      gravavel: false,
    };
    const avisa = (t, erro) => { try { api.aoAvisar(t, !!erro); } catch (e) { /* ignora */ } };

    // ---------- IndexedDB (guarda o handle da pasta) ----------
    function abreDb() {
      return new Promise((ok, falha) => {
        const req = indexedDB.open(DB_NOME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore("kv");
        req.onsuccess = () => ok(req.result);
        req.onerror = () => falha(req.error);
      });
    }
    async function dbGet(chave) {
      const db = await abreDb();
      return new Promise((ok, falha) => {
        const r = db.transaction("kv").objectStore("kv").get(chave);
        r.onsuccess = () => ok(r.result); r.onerror = () => falha(r.error);
      });
    }
    async function dbSet(chave, valor) {
      const db = await abreDb();
      return new Promise((ok, falha) => {
        const t = db.transaction("kv", "readwrite");
        t.objectStore("kv").put(valor, chave);
        t.oncomplete = () => ok(); t.onerror = () => falha(t.error);
      });
    }

    // ---------- Leitura da pasta ----------
    function extensaoOk(nome) {
      if (!exts) return true;
      const n = nome.toLowerCase();
      if (n.startsWith("~$")) return false; // arquivo temporário do Office aberto
      return exts.some((e) => n.endsWith(e));
    }

    async function listar(dir, prefixo, nivel, saida) {
      for await (const [nome, h] of dir.entries()) {
        if (nome.startsWith(".")) continue; // pastas/arquivos ocultos
        if (h.kind === "directory") {
          if (nivel < op.maxNiveis) await listar(h, prefixo + nome + "/", nivel + 1, saida);
        } else if (extensaoOk(nome)) {
          let arquivo = null, tamanho = 0, modificado = null;
          try { arquivo = await h.getFile(); tamanho = arquivo.size; modificado = new Date(arquivo.lastModified); }
          catch (e) { /* OneDrive ainda baixando: lê depois em lerConteudo */ }
          saida.push({ nome: prefixo + nome, arquivo, handle: h, tamanho, modificado });
        }
      }
      return saida;
    }

    async function montaResultado(handle) {
      try {
        const arquivos = await listar(handle, "", 1, []);
        arquivos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
        api.handleAtual = handle;
        api.gravavel = (await handle.queryPermission({ mode: "readwrite" })) === "granted";
        return { pasta: handle.name, gravavel: true, arquivos };
      } catch (e) {
        trataErro(e);
        return null;
      }
    }

    function trataErro(e) {
      const n = e && e.name;
      if (n === "AbortError") return; // pessoa fechou a janela
      if (n === "NotFoundError" || n === "NotReadableError") {
        avisa("A pasta conectada não foi encontrada (foi renomeada, movida ou o OneDrive não terminou de sincronizar). Clique em \"Conectar pasta\" e escolha de novo.", true);
      } else if (n === "NotAllowedError" || n === "SecurityError") {
        avisa("O navegador não liberou o acesso à pasta. Clique em \"Conectar pasta\" e aceite o pedido de permissão.", true);
      } else {
        avisa("Não foi possível ler a pasta: " + ((e && e.message) || e), true);
      }
    }

    // ---------- Escolher pasta ----------
    api.escolher = async function () {
      if (!api.suportado) {
        avisa("Este navegador não conecta pastas. Use o Chrome ou o Edge no computador, ou o modo alternativo (só leitura).", true);
        return null;
      }
      if (!global.isSecureContext) {
        avisa("A conexão de pasta só funciona em https ou localhost (não em arquivo aberto direto do disco).", true);
        return null;
      }
      const modoSeguro = localStorage.getItem(CHAVE_MODO_SEGURO) === "1";
      const params = { id: ESC.slice(0, 32).replace(/[^a-zA-Z0-9_-]/g, "_"), mode: "read" };
      if (modoSeguro) params.startIn = "desktop";

      // A janela pode não aparecer (OneDrive travado). Percebe em 4 s e avisa.
      let abriu = false;
      const vigia = setTimeout(() => {
        if (!abriu) {
          localStorage.setItem(CHAVE_MODO_SEGURO, "1");
          avisa("A janela de escolha está demorando (o OneDrive pode estar travado). Se ela não aparecer, feche e clique de novo: a próxima tentativa abre na Área de Trabalho.", true);
        }
      }, op.tempoJanelaMs);
      const marca = () => { abriu = true; };
      global.addEventListener("blur", marca, { once: true });

      let handle;
      try {
        handle = await global.showDirectoryPicker(params);
      } catch (e) {
        clearTimeout(vigia);
        trataErro(e);
        return null;
      } finally {
        global.removeEventListener("blur", marca);
      }
      clearTimeout(vigia);
      localStorage.removeItem(CHAVE_MODO_SEGURO);
      try { await dbSet(CHAVE_HANDLE, handle); } catch (e) { /* sem IndexedDB: só não lembra */ }
      return montaResultado(handle);
    };

    // Modo alternativo (Firefox, celular): lê a pasta, não grava nem lembra.
    api.escolherClassico = function () {
      return new Promise((ok) => {
        const inp = document.createElement("input");
        inp.type = "file";
        inp.webkitdirectory = true;
        inp.multiple = true;
        inp.style.display = "none";
        inp.onchange = () => {
          const lista = Array.from(inp.files || []);
          const arquivos = [];
          let raiz = "";
          for (const f of lista) {
            const partes = (f.webkitRelativePath || f.name).split("/");
            raiz = raiz || (partes.length > 1 ? partes[0] : "");
            const rel = partes.length > 1 ? partes.slice(1) : partes;
            if (rel.some((p) => p.startsWith("."))) continue;
            if (rel.length - 1 >= op.maxNiveis) continue;
            if (!extensaoOk(rel[rel.length - 1])) continue;
            arquivos.push({ nome: rel.join("/"), arquivo: f, handle: null, tamanho: f.size, modificado: new Date(f.lastModified) });
          }
          arquivos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
          inp.remove();
          api.handleAtual = null;
          api.gravavel = false;
          ok({ pasta: raiz || "pasta", gravavel: false, arquivos });
        };
        document.body.appendChild(inp);
        inp.click();
      });
    };

    // ---------- Reconectar ao abrir ----------
    api.reconectarAoAbrir = async function (aoConectar, seletorBotao) {
      try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { /* ok */ }
      if (!api.suportado) return;
      let handle;
      try { handle = await dbGet(CHAVE_HANDLE); } catch (e) { return; }
      if (!handle) return;

      const tenta = async () => {
        const r = await montaResultado(handle);
        if (r) aoConectar(r);
      };
      let estado = "prompt";
      try { estado = await handle.queryPermission({ mode: "read" }); } catch (e) { /* ok */ }
      if (estado === "granted") { await tenta(); return; }

      // Sem "Permitir em todas as visitas": reconecta no primeiro clique em qualquer lugar.
      const botao = seletorBotao ? document.querySelector(seletorBotao) : null;
      avisa("Clique em qualquer lugar da página para reabrir a pasta \"" + handle.name + "\".", false);
      const noClique = async (ev) => {
        if (botao && (ev.target === botao || botao.contains(ev.target))) return; // botão escolhe outra pasta
        document.removeEventListener("click", noClique, true);
        try {
          const p = await handle.requestPermission({ mode: "read" });
          if (p === "granted") await tenta();
          else avisa("Acesso à pasta não liberado. Use \"Conectar pasta\".", true);
        } catch (e) { trataErro(e); }
      };
      document.addEventListener("click", noClique, true);
    };

    // ---------- Conteúdo (com nova tentativa para OneDrive) ----------
    api.lerConteudo = async function (item, tentativas) {
      const max = tentativas || 4;
      let ultimoErro;
      for (let i = 0; i < max; i++) {
        try {
          const f = item.handle ? await item.handle.getFile() : item.arquivo;
          return await f.arrayBuffer();
        } catch (e) {
          ultimoErro = e;
          await new Promise((r) => setTimeout(r, 800 * (i + 1)));
        }
      }
      avisa("Não foi possível ler \"" + item.nome + "\". Se estiver no OneDrive, marque \"Sempre manter neste dispositivo\" e tente de novo.", true);
      throw ultimoErro;
    };

    // ---------- Gravação ----------
    async function garanteGravacao() {
      const h = api.handleAtual;
      if (!h) throw new Error("Nenhuma pasta conectada com gravação (no modo alternativo as alterações ficam só neste navegador).");
      let p = await h.queryPermission({ mode: "readwrite" });
      if (p !== "granted") p = await h.requestPermission({ mode: "readwrite" });
      if (p !== "granted") throw new Error("Permissão de gravação negada.");
      api.gravavel = true;
      return h;
    }

    async function pegaArquivo(dir, caminho, criar) {
      const partes = caminho.split("/").filter(Boolean);
      for (let i = 0; i < partes.length - 1; i++) dir = await dir.getDirectoryHandle(partes[i], { create: criar });
      return dir.getFileHandle(partes[partes.length - 1], { create: criar });
    }

    let fila = Promise.resolve();
    function naFila(fn) {
      const p = fila.then(fn, fn);
      fila = p.catch(() => {});
      return p;
    }

    api.gravarArquivo = function (nome, conteudo) {
      return naFila(async () => {
        const dir = await garanteGravacao();
        const fh = await pegaArquivo(dir, nome, true);
        const w = await fh.createWritable();
        await w.write(conteudo);
        await w.close();
      });
    };

    api.lerJson = async function (nome) {
      if (!api.handleAtual) return null;
      try {
        const fh = await pegaArquivo(api.handleAtual, nome, false);
        const txt = await (await fh.getFile()).text();
        return txt.trim() ? JSON.parse(txt) : {};
      } catch (e) {
        if (e && e.name === "NotFoundError") return {};
        throw e;
      }
    };

    // Lê o JSON na hora, aplica só a mudança e grava (fila: uma gravação por vez).
    api.atualizarJson = function (nome, altera) {
      // Fila na aba e trava entre abas (Web Locks). JSON corrompido não é sobrescrito.
      const executa = async () => {
        const dir = await garanteGravacao();
        const fh = await pegaArquivo(dir, nome, true);
        let dados = {};
        const txt = await (await fh.getFile()).text();
        if (txt.trim()) {
          try { dados = JSON.parse(txt); } catch (e) {
            throw new Error("o arquivo “" + nome + "” não é um JSON válido; nada foi gravado para não apagar o que está nele. Confira o arquivo no OneDrive (Histórico de versões).");
          }
        }
        const r = altera(dados);
        if (r !== undefined) dados = r;
        const w = await fh.createWritable();
        await w.write(JSON.stringify(dados, null, 2));
        await w.close();
        return dados;
      };
      return naFila(() => (navigator.locks ? navigator.locks.request(ESC + "::json:" + nome, executa) : executa()));
    };

    return api;
  }

  // Confere se um .xlsx (zip) chegou inteiro antes de abrir: arquivo cortado (OneDrive ainda baixando)
  // pode travar a leitura da planilha. Procura o fim do zip (assinatura PK 05 06) no final do arquivo.
  function planilhaCompleta(buffer) {
    const b = new Uint8Array(buffer);
    if (b.length < 4) return false;
    const zip = b[0] === 0x50 && b[1] === 0x4b;
    if (!zip) return true; // .xls antigo ou outro formato: a leitura decide
    const ini = Math.max(0, b.length - 65557);
    for (let i = b.length - 22; i >= ini; i--) {
      if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 0x05 && b[i + 3] === 0x06) return true;
    }
    return false;
  }

  global.criaPastaConectada = criaPastaConectada;
  global.planilhaCompleta = planilhaCompleta;
})(window);
