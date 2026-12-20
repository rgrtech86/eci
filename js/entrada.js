/* Tela de entrada do site de vendas (site/vendas.html): o símbolo do ECI se monta, os fluxos do Mercado Livre (violeta) e da
 * Shopee (ciano) correm para o centro e, se a pessoa tocar "Entrar e ouvir", a IA dá as boas-vindas em voz alta, com legenda.
 *
 * - Carregado no <head> SEM defer: só decide se a tela vai aparecer e põe a capa escura (html.ent-vai, em css/entrada.css),
 *   para a página não piscar antes; a tela é montada quando o HTML termina de chegar. Se algo falhar, a capa some sozinha
 *   (2,5 s) e a página segue normal: a página inteira continua no HTML (Google e leitores de tela leem tudo).
 * - Aparece uma vez por aba: guarda só a marca "eci-entrada" = "1" no sessionStorage (fica no navegador, some ao fechar a aba,
 *   não vai a servidor nenhum). Sem sessionStorage, aparece a cada carregamento (com "Pular").
 * - Não aparece: com endereço com #seção (quem veio de um link para uma parte da página, como o menu da calculadora), para
 *   robôs de busca e no navegador controlado por teste automático (a não ser com ?entrada=1 no endereço, que o
 *   testes/entrada_site_test.py usa). ?entrada=0 desliga.
 * - O som só toca depois do toque em "Entrar e ouvir" (o navegador não deixa tocar sozinho). A voz é gratuita, gerada pelo
 *   ECI (frontend/ferramentas/gerar_voz.py): masculina = Supertonic M2 (padrão), feminina = Kokoro pf_dora.
 * - Sem biblioteca de fora, sem pedido para fora do site, sem script embutido (CSP do site/.htaccess: script 'self').
 */
(function () {
  "use strict";
  var w = window, d = document, raiz = d.documentElement, CHAVE = "eci-entrada";
  var busca = location.search;
  var forcar = /[?&]entrada=1\b/.test(busca);

  function jaViu() { try { return w.sessionStorage.getItem(CHAVE) === "1"; } catch (e) { return false; } }
  function marcar() { try { w.sessionStorage.setItem(CHAVE, "1"); } catch (e) { /* sem armazenamento: aparece de novo no próximo carregamento */ } }

  if (/[?&]entrada=0\b/.test(busca) || jaViu() || location.hash.length > 1) return;
  if (!forcar && (navigator.webdriver || /bot|crawl|spider|slurp|lighthouse|headless|preview/i.test(navigator.userAgent || ""))) return;
  if (!("querySelector" in d) || !w.requestAnimationFrame) return;

  raiz.classList.add("ent-vai");

  /* ---------- o que a IA fala, e quando cada palavra começa (s), medido no próprio áudio ---------- */
  var TEXTO = "Olá, eu sou a inteligência do ECI. Eu junto o Mercado Livre e a Shopee numa tela só, e mostro quanto sobra de verdade em cada venda. Seja bem-vindo!";
  var DESTAQUE = { 21: 1, 22: 1, 23: 1 };              // "sobra de verdade" (posição da palavra, a partir de 0)
  var VOZES = {
    masculina: { nome: "masculina", arq: "audio/boas-vindas-masculina.mp3", dur: 10.16,
      t: [0.3, 0.74, 0.8, 0.96, 1.06, 1.62, 1.8, 2.66, 2.92, 3.14, 3.3, 3.5, 3.94, 4.16, 4.3, 4.74, 4.88, 5.26, 5.62, 6.16, 6.62, 6.88, 7.34, 7.46, 7.84, 8.06, 8.26, 9.16, 9.56] },
    feminina: { nome: "feminina", arq: "audio/boas-vindas-feminina.mp3", dur: 10.75,
      t: [0.3, 0.88, 0.92, 1.08, 1.2, 1.82, 1.96, 2.92, 3.08, 3.36, 3.52, 3.74, 4.22, 4.54, 4.68, 4.98, 5.14, 5.42, 5.76, 6.4, 6.78, 7.02, 7.46, 7.6, 7.96, 8.26, 8.52, 9.46, 9.86] }
  };
  var calmo = w.matchMedia && w.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var SIMBOLO = '<svg class="ent-simbolo" viewBox="0 0 120 120" aria-hidden="true" focusable="false"><defs>' +
    '<linearGradient id="ent-gv" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#7C3AED"/><stop offset="1" stop-color="#A78BFA"/></linearGradient>' +
    '<linearGradient id="ent-gc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22D3EE"/><stop offset="1" stop-color="#06B6D4"/></linearGradient></defs>' +
    '<g class="giro"><path class="a1" pathLength="1" d="M33.24 89.72A40 40 0 1 1 90.64 34.29" fill="none" stroke="url(#ent-gv)" stroke-width="14" stroke-linecap="round"/>' +
    '<path class="a2" pathLength="1" d="M97.59 73.68A40 40 0 0 1 46.32 97.59" fill="none" stroke="url(#ent-gc)" stroke-width="14" stroke-linecap="round"/>' +
    '<circle class="pt" cx="99.39" cy="53.06" r="8" fill="#22D3EE"/></g></svg>';
  var I_SETA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  function montarHTML() {
    var palavras = TEXTO.split(" ").map(function (p, i) { return '<span' + (DESTAQUE[i] ? ' class="dest"' : "") + ">" + p + "</span>"; }).join(" ");
    return '<canvas class="ent-ceu" aria-hidden="true"></canvas>' +
      '<button type="button" class="ent-pular" data-ent="pular">Pular ' + I_SETA + ' <kbd>Esc</kbd></button>' +
      '<div class="ent-caixa">' +
        '<div class="ent-orbe"><canvas class="ent-ondas" aria-hidden="true"></canvas><span class="ent-aneis" aria-hidden="true"><i></i><i></i><i></i></span>' + SIMBOLO + "</div>" +
        '<p class="ent-marca ent-sobe d0"><b>ECI</b><span>E-Commerce Intelligence</span></p>' +
        '<div class="ent-pilha">' +
          '<div class="ent-convite">' +
            '<h2 id="ent-titulo" class="ent-h ent-sobe d1">Saiba quanto <span class="ent-grad">sobra de verdade</span> em cada venda</h2>' +
            '<p class="ent-sub ent-sobe d2"><span><i class="ml"></i>Mercado Livre</span><span>+</span><span><i class="sh"></i>Shopee</span><span>numa tela só.</span></p>' +
            '<div class="ent-botoes ent-sobe d3">' +
              '<button type="button" class="ent-btn pri" data-ent="ouvir"><span class="play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg></span>Entrar e ouvir<small>10 s</small></button>' +
              '<button type="button" class="ent-btn sec" data-ent="entrar">Entrar sem som ' + I_SETA + "</button>" +
            "</div>" +
            '<div class="ent-voz ent-sobe d4"><span id="ent-voz-rot">Voz da IA</span>' +
              '<span class="ent-troca" role="group" aria-labelledby="ent-voz-rot">' +
                '<button type="button" data-voz="masculina" aria-pressed="true">Masculina</button>' +
                '<button type="button" data-voz="feminina" aria-pressed="false">Feminina</button>' +
              "</span></div>" +
          "</div>" +
          '<div class="ent-fala">' +
            '<span class="ent-selo" aria-hidden="true"><span class="ent-eq"><i></i><i></i><i></i><i></i></span>IA falando</span>' +
            '<p class="ent-legenda" aria-hidden="true">' + palavras + "</p>" +
            '<div class="ent-barra" aria-hidden="true"><i></i></div>' +
            '<button type="button" class="ent-outra" data-ent="outra">Ouvir com a voz feminina</button>' +
          "</div>" +
        "</div>" +
      "</div>" +
      '<audio preload="auto"></audio>';
  }

  function iniciar() {
    if (!d.body) { raiz.classList.remove("ent-vai"); return; }
    var caixa = d.createElement("div");
    caixa.className = "ent";
    caixa.id = "eci-entrada";
    caixa.setAttribute("role", "dialog");
    caixa.setAttribute("aria-modal", "true");
    caixa.setAttribute("aria-label", "Boas-vindas ao ECI");
    caixa.setAttribute("aria-describedby", "ent-titulo");
    caixa.innerHTML = montarHTML();

    var q = function (s) { return caixa.querySelector(s); };
    var ceu = q(".ent-ceu"), ondas = q(".ent-ondas"), orbe = q(".ent-orbe"), audio = q("audio"), barra = q(".ent-barra i");
    var spans = [].slice.call(caixa.querySelectorAll(".ent-legenda span"));
    var voz = VOZES.masculina, fechada = false, falando = false, fimFala = 0, quadro = 0, inicioFalso = 0;
    var ctxAudio = null, analisador = null, dadosFreq = null, nivel = 0;
    var semFundo = [];

    audio.src = voz.arq;
    d.body.appendChild(caixa);
    marcar();
    raiz.classList.add("ent-aberta");
    raiz.classList.remove("ent-vai");
    // a página por baixo fica fora do alcance do teclado e do leitor de tela enquanto a tela está aberta
    [].forEach.call(d.body.children, function (el) {
      if (el !== caixa && !el.hasAttribute("inert") && el.tagName !== "SCRIPT") { el.setAttribute("inert", ""); semFundo.push(el); }
    });
    var foco = q('[data-ent="ouvir"]');
    try { foco.focus({ preventScroll: true }); } catch (e) { foco.focus(); }

    /* ---------- fechar: a tela se abre do centro para a página ---------- */
    function fechar() {
      if (fechada) return;
      fechada = true;
      try { audio.pause(); } catch (e) { /* nada */ }
      d.removeEventListener("keydown", teclas, true);
      semFundo.forEach(function (el) { el.removeAttribute("inert"); });
      if (centro.y) { caixa.style.setProperty("--ent-cx", Math.round(centro.x) + "px"); caixa.style.setProperty("--ent-cy", Math.round(centro.y) + "px"); }   // abre a partir do símbolo
      caixa.classList.add("ent-saindo");
      raiz.classList.remove("ent-aberta");
      reverHeroi();
      setTimeout(function () {
        cancelAnimationFrame(quadro);
        if (ctxAudio && ctxAudio.close) { try { ctxAudio.close(); } catch (e) { /* nada */ } }
        if (caixa.parentNode) caixa.parentNode.removeChild(caixa);
        try { w.dispatchEvent(new Event("eci-entrada-fechou")); } catch (e) { /* navegador antigo */ }
      }, calmo ? 250 : 1000);
    }
    // a primeira dobra da página faz a própria entrada de novo, agora que dá para ver
    function reverHeroi() {
      if (calmo || raiz.classList.contains("sem-entrada")) return;
      var hs = [].slice.call(d.querySelectorAll(".heroi [data-r]"));
      hs.forEach(function (el) { el.classList.remove("in"); });
      void raiz.offsetHeight;
      setTimeout(function () { hs.forEach(function (el) { el.classList.add("in"); }); }, 260);
    }

    /* ---------- falar ---------- */
    function ligarAnalisador() {
      if (ctxAudio || location.protocol === "file:") return;      // no arquivo local o navegador emudece o som analisado
      var AC = w.AudioContext || w.webkitAudioContext;
      if (!AC) return;
      try {
        ctxAudio = new AC();
        var fonte = ctxAudio.createMediaElementSource(audio);
        analisador = ctxAudio.createAnalyser();
        analisador.fftSize = 256;
        analisador.smoothingTimeConstant = 0.72;
        fonte.connect(analisador);
        analisador.connect(ctxAudio.destination);
        dadosFreq = new Uint8Array(analisador.frequencyBinCount);
      } catch (e) { analisador = null; }
    }
    function falar() {
      if (fechada) return;
      ligarAnalisador();
      if (ctxAudio && ctxAudio.state === "suspended") { try { ctxAudio.resume(); } catch (e) { /* nada */ } }
      falando = true;
      fimFala = 0;
      caixa.classList.add("ent-falando");
      spans.forEach(function (s) { s.classList.remove("dito"); });
      var pular = q('[data-ent="pular"]');
      try { pular.focus({ preventScroll: true }); } catch (e) { pular.focus(); }
      try { audio.currentTime = 0; } catch (e) { /* ainda sem dados */ }
      var p = audio.play();
      inicioFalso = 0;
      // sem som (bloqueado ou arquivo com problema): a legenda corre no tempo da fala, e a tela abre no fim
      var semSom = function () { if (!fechada && falando && !inicioFalso) inicioFalso = performance.now(); };
      if (p && p.catch) p.catch(semSom);
      audio.onerror = semSom;
    }
    function tempoFala() {
      if (inicioFalso) return (performance.now() - inicioFalso) / 1000;
      return audio.currentTime || 0;
    }
    audio.addEventListener("ended", function () { acabouFala(); });
    function acabouFala() {
      if (fimFala || fechada) return;
      fimFala = performance.now();
      spans.forEach(function (s) { s.classList.add("dito"); });
      setTimeout(fechar, calmo ? 600 : 900);
    }

    function trocarVoz(nome) {
      if (!VOZES[nome] || VOZES[nome] === voz) return;
      voz = VOZES[nome];
      [].forEach.call(caixa.querySelectorAll("[data-voz]"), function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-voz") === nome ? "true" : "false"); });
      q('[data-ent="outra"]').textContent = "Ouvir com a voz " + (nome === "masculina" ? "feminina" : "masculina");
      var tocava = falando && !fimFala;
      try { audio.pause(); } catch (e) { /* nada */ }
      audio.src = voz.arq;
      audio.load();
      if (tocava) falar();
    }

    /* ---------- cliques e teclado ---------- */
    caixa.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("button") : null;
      if (!b) return;
      var acao = b.getAttribute("data-ent");
      if (acao === "ouvir") falar();
      else if (acao === "entrar" || acao === "pular") fechar();
      else if (acao === "outra") trocarVoz(voz.nome === "masculina" ? "feminina" : "masculina");
      else if (b.hasAttribute("data-voz")) trocarVoz(b.getAttribute("data-voz"));
    });
    function teclas(e) {
      if (fechada) return;
      if (e.key === "Escape" || e.key === "Esc") { e.preventDefault(); e.stopPropagation(); fechar(); return; }
      if (e.key === "Tab") {                                      // o foco fica dentro da tela
        var fs = [].filter.call(caixa.querySelectorAll("button"), function (b) { return b.offsetParent !== null && getComputedStyle(b).visibility !== "hidden"; });
        if (!fs.length) return;
        var i = fs.indexOf(d.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); fs[fs.length - 1].focus(); }
        else if (!e.shiftKey && (i === -1 || i === fs.length - 1)) { e.preventDefault(); fs[0].focus(); }
      }
    }
    d.addEventListener("keydown", teclas, true);

    /* ---------- desenho: fluxos de dados, estrelas e as ondas da voz em volta do símbolo ---------- */
    var cx = ceu.getContext && ceu.getContext("2d"), ox = ondas.getContext && ondas.getContext("2d");
    var W = 0, H = 0, centro = { x: 0, y: 0 }, fluxos = [], estrelas = [], tamOnda = 0, dpr = 1;
    var N_BARRAS = 72, CORES = [];
    for (var k = 0; k < N_BARRAS; k++) {
      var f = Math.abs(((k / N_BARRAS) * 2) - 1);              // violeta no alto, ciano embaixo (as duas cores do símbolo)
      CORES.push("rgba(" + Math.round(167 + (103 - 167) * f) + "," + Math.round(139 + (232 - 139) * f) + "," + Math.round(250 + (249 - 250) * f) + ",");
    }
    function novoFluxo(espalhar) {
      var lado = Math.random() < 0.5 ? -1 : 1;
      return { lado: lado, y0: Math.random() * H, curva: (Math.random() - 0.5) * H * 0.6, t: espalhar ? Math.random() : 0,
        vel: 0.09 + Math.random() * 0.12, larg: 1 + Math.random() * 1.2 };
    }
    function ponto(p, t) {
      var x0 = lado0(p), y0 = p.y0, x1 = centro.x, y1 = centro.y;
      var mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + p.curva, u = 1 - t;
      return { x: u * u * x0 + 2 * u * t * mx + t * t * x1, y: u * u * y0 + 2 * u * t * my + t * t * y1 };
    }
    function lado0(p) { return p.lado < 0 ? -20 : W + 20; }
    function medir() {
      dpr = Math.min(w.devicePixelRatio || 1, 1.5);
      W = caixa.clientWidth; H = caixa.clientHeight;
      if (cx) { ceu.width = Math.round(W * dpr); ceu.height = Math.round(H * dpr); cx.setTransform(dpr, 0, 0, dpr, 0, 0); }
      var r = orbe.getBoundingClientRect();
      centro.x = r.left + r.width / 2; centro.y = r.top + r.height / 2;
      tamOnda = ondas.clientWidth;
      if (ox) { ondas.width = Math.round(tamOnda * dpr); ondas.height = Math.round(tamOnda * dpr); ox.setTransform(dpr, 0, 0, dpr, 0, 0); }
      ceuPintado = false;
      var n = W < 600 ? 26 : 52;
      fluxos = []; estrelas = [];
      for (var i = 0; i < n; i++) fluxos.push(novoFluxo(true));
      for (var j = 0; j < (W < 600 ? 40 : 90); j++) estrelas.push({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.2 + 0.3, fase: Math.random() * 6.3 });
    }
    var ultimo = 0, ceuPintado = false;
    function pintarCeu(agora, dt) {
      if (!cx) return;
      var s = agora / 1000;
      cx.clearRect(0, 0, W, H);
      for (var i = 0; i < estrelas.length; i++) {
        var e = estrelas[i];
        cx.globalAlpha = calmo ? 0.35 : 0.18 + 0.32 * (0.5 + 0.5 * Math.sin(s * 1.3 + e.fase));
        cx.fillStyle = "#c4b5fd";
        cx.fillRect(e.x, e.y, e.r, e.r);
      }
      cx.globalAlpha = 1;
      cx.lineCap = "round";
      var acelera = 1 + nivel * 2.2;
      for (var j = 0; j < fluxos.length; j++) {
        var p = fluxos[j];
        if (!calmo) p.t += p.vel * acelera * dt;
        if (p.t >= 1) { fluxos[j] = novoFluxo(false); continue; }
        var a = ponto(p, Math.max(0, p.t - 0.06)), b = ponto(p, p.t);
        var luz = Math.min(1, p.t * 3) * (p.t > 0.86 ? (1 - p.t) / 0.14 : 1);
        cx.strokeStyle = (p.lado < 0 ? "rgba(167,139,250," : "rgba(103,232,249,") + (0.55 * luz).toFixed(3) + ")";
        cx.lineWidth = p.larg;
        cx.beginPath(); cx.moveTo(a.x, a.y); cx.lineTo(b.x, b.y); cx.stroke();
        cx.fillStyle = p.lado < 0 ? "rgba(221,214,254," + luz.toFixed(3) + ")" : "rgba(165,243,252," + luz.toFixed(3) + ")";
        cx.fillRect(b.x - 1, b.y - 1, 2, 2);
      }
    }
    function lerNivel(s) {
      var alvo = 0, bandas = null;
      if (falando && !fimFala) {
        if (analisador && !inicioFalso) {
          analisador.getByteFrequencyData(dadosFreq);
          var soma = 0;
          for (var i = 2; i < 48; i++) soma += dadosFreq[i];
          alvo = Math.min(1, soma / (46 * 150));
          bandas = dadosFreq;
        } else {
          // sem analisador (arquivo local ou navegador antigo): pulsa nas palavras, pelo tempo da fala
          var t = tempoFala(), dentro = false;
          for (var j = 0; j < voz.t.length; j++) if (t >= voz.t[j] && t < (voz.t[j + 1] || voz.dur) && t < voz.t[j] + 0.5) { dentro = true; break; }
          alvo = dentro ? 0.45 + 0.35 * Math.abs(Math.sin(s * 11)) : 0.08;
        }
      }
      nivel += (alvo - nivel) * (alvo > nivel ? 0.45 : 0.12);
      return bandas;
    }
    function pintarOndas(s, bandas) {
      if (!ox) return;
      var m = tamOnda / 2, r0 = orbe.clientWidth * 0.5;
      ox.clearRect(0, 0, tamOnda, tamOnda);
      ox.lineCap = "round";
      ox.lineWidth = Math.max(2, tamOnda / 150);
      for (var i = 0; i < N_BARRAS; i++) {
        var ang = (i / N_BARRAS) * Math.PI * 2 - Math.PI / 2, v;
        if (bandas) { var bin = 2 + (i < N_BARRAS / 2 ? i : N_BARRAS - i); v = bandas[bin] / 255; }
        else v = calmo ? 0.06 : 0.05 + 0.05 * Math.sin(s * 2 + i * 0.5) + nivel * (0.35 + 0.3 * Math.sin(s * 9 + i * 1.7));
        v = Math.max(0.02, v);
        var comp = 3 + v * r0 * 0.58, ini = r0 * 1.02;
        ox.strokeStyle = CORES[i] + (0.25 + Math.min(0.7, v)).toFixed(3) + ")";
        ox.beginPath();
        ox.moveTo(m + Math.cos(ang) * ini, m + Math.sin(ang) * ini);
        ox.lineTo(m + Math.cos(ang) * (ini + comp), m + Math.sin(ang) * (ini + comp));
        ox.stroke();
      }
    }
    function legenda() {
      if (!falando) return;
      var t = tempoFala();
      for (var i = 0; i < spans.length; i++) {
        var dito = t >= voz.t[i] - 0.05 || !!fimFala;
        if (dito !== spans[i].classList.contains("dito")) spans[i].classList.toggle("dito", dito);
      }
      barra.style.transform = "scaleX(" + Math.min(1, t / voz.dur).toFixed(4) + ")";
      if (inicioFalso && t >= voz.dur) acabouFala();
    }
    function laco(agora) {
      if (fechada) return;
      var dt = Math.min(0.05, ultimo ? (agora - ultimo) / 1000 : 0.016);
      ultimo = agora;
      var s = agora / 1000;
      var bandas = lerNivel(s);
      orbe.style.setProperty("--nivel", nivel.toFixed(3));
      if (!d.hidden) {
        if (!calmo || !ceuPintado) { pintarCeu(agora, dt); ceuPintado = true; }   // movimento reduzido: o fundo é pintado uma vez, parado
        pintarOndas(s, bandas);
      }
      legenda();
      quadro = requestAnimationFrame(laco);
    }
    medir();
    var esperaMedir = 0;
    w.addEventListener("resize", function () { clearTimeout(esperaMedir); esperaMedir = setTimeout(function () { if (!fechada) medir(); }, 120); });
    setTimeout(function () { if (!fechada) medir(); }, 400);    // depois das fontes: o orbe pode ter mudado de lugar
    quadro = requestAnimationFrame(laco);
  }

  function pronto() {
    try { iniciar(); } catch (e) {
      raiz.classList.remove("ent-vai", "ent-aberta");
      var c = d.getElementById("eci-entrada");
      if (c && c.parentNode) c.parentNode.removeChild(c);
      [].forEach.call(d.querySelectorAll("[inert]"), function (el) { el.removeAttribute("inert"); });
    }
  }
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", pronto);
  else pronto();
})();
