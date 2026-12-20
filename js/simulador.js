/* Simulador de recarga da página de vendas (site/vendas.html, seção Preços).
 *
 * Tudo roda no navegador: nada é enviado a servidor, sem cookie, sem guardar nada.
 *
 * OS VALORES são os de backend/cobranca.py (a fonte única da cobrança do ECI). Mudou um preço lá? Mude aqui também:
 * testes/simulador_precos_test.py compara esta lista e estas constantes com o cobranca.py e avisa quando o site ficou velho.
 *
 * A CONTA é a mesma do ECI:
 *  - diária de cada função = preço do mês × 100 ÷ 30, arredondada para cima no centavo (cobranca._diaria), por função;
 *  - por dia, as funções somadas pagam no máximo TETO_DIA (R$ 9,90) e, no mês do calendário, no máximo TETO_MES (R$ 297);
 *    o que passa sai por R$ 0,00 (cobranca._devidos). A capacidade extra fica fora dos dois tetos;
 *  - o dia é cobrado inteiro ou nada: sem saldo para o dia todo, as funções pausam (cobranca._cobrar_dia). Por isso a
 *    duração é contada dia a dia, a partir de hoje (horário de São Paulo), com o teto do mês recomeçando no dia 1º;
 *  - bônus da recarga = valor × % da faixa ÷ 100, arredondado para baixo no centavo (cobranca._aplicar_pagamento);
 *  - "por mês" = soma dos preços do mês até o teto, mais a capacidade extra (cobranca._custo).
 * Todo valor em centavos inteiros.
 */
(function () {
  "use strict";

  // ------------------------------------------------------------------ os valores (= backend/cobranca.py)
  // grupos na ordem e com os nomes da tabela "Ver as 37 funções"; dentro deles, a ordem de cobranca.PRECOS.
  // nome = o do app (cobranca.nome_de); mes = reais por mês (cobranca.PRECOS)
  var GRUPOS = [
    ["Alertas completos", [["dinheiro_volta", "Dinheiro de volta", 29], ["escudo", "Escudo de penalidades", 19], ["quedas", "Detetive de quedas", 19],
      ["resumo_dia", "Resumo do dia", 9]]],
    ["Vendas e caixa", [["caixa", "Caixa e contas", 12]]],
    ["Anúncios", [["raiox_anuncios", "Raio-X dos anúncios", 19], ["catalogo", "Catálogo e Full", 12], ["qualidade", "Qualidade dos anúncios", 12],
      ["ml_ao_vivo", "Mercado Livre ao vivo", 9], ["shopee_ao_vivo", "Shopee ao vivo", 9], ["divergencias", "Divergências entre contas", 9], ["kits", "Kits", 5]]],
    ["Preços", [["precos", "Preços e concorrência", 29], ["piso_preco", "Piso de preço", 19], ["corrida_precos", "Corrida de preços", 19],
      ["promo_margem", "Margem antes da promoção", 12], ["ofertas_mkt", "Ofertas dos marketplaces", 12], ["impulso", "Impulsionar vendas", 12]]],
    ["Estoque", [["estoque", "Controle de estoque", 29], ["comprar_vender", "Comprar para vender mais", 19], ["reposicao_full", "Reposição no Full", 19],
      ["pedidos_compra", "Pedidos de compra", 12], ["avisos_estoque", "Avisos de estoque", 9], ["mapeamento", "Mapeamento de SKU e kits", 9],
      ["ponte_upseller", "Ponte com o UpSeller", 9], ["fornecedores", "Fornecedores", 5]]],
    ["Inteligência", [["estudo", "Estudo de mercado", 39], ["oportunidades", "Oportunidades", 19], ["ranqueamento", "Categorias e ranqueamento", 19],
      ["perdidas", "Vendas perdidas", 12], ["decisoes", "Decisões e tarefas", 12], ["datas_fortes", "Plano para datas fortes", 9],
      ["acompanhamento", "Acompanhamento do cenário", 9], ["melhor_mes", "Melhor mês", 5], ["explicar", "Perguntar à IA", 5]]],
    ["Atendimento e Ads", [["ads", "Anúncios pagos (Ads)", 19], ["atendimento", "Perguntas e mensagens", 12]]]
  ];
  var TETO_DIA = 990, TETO_MES = 29700;                         // centavos
  var CAPACIDADE = { conta_extra: 15, usuario_extra: 9, leitura_hora: 19 };   // reais por mês, fora do teto
  var LIMITES = { contas: 2, usuarios: 1 };                     // o que a base grátis já inclui
  var PRECO_IA = { agente: 300, pergunte: 99, robo: 150, anuncio: 390 };      // centavos por uso, fora do teto
  var RECARGA_MIN = 10000, RECARGA_MAX = 500000;
  var RECARGAS = [10000, 20000, 50000, 100000];
  var BONUS = [[100000, 15], [50000, 10], [20000, 5]];          // a partir de (centavos): % de crédito a mais
  // atalhos de combinação: só funções que existem acima
  var COMBOS = [
    { id: "comecar", nome: "Para começar", funcoes: ["dinheiro_volta", "escudo", "resumo_dia", "explicar"] },
    { id: "crescendo", nome: "Loja crescendo", funcoes: ["dinheiro_volta", "escudo", "quedas", "resumo_dia", "caixa", "raiox_anuncios", "precos", "piso_preco",
      "estoque", "reposicao_full", "avisos_estoque", "explicar", "atendimento"] },
    { id: "tudo", nome: "Tudo ligado (teto)", funcoes: null }        // null = todas
  ];

  var FUNCOES = [], PRECO = {}, NOME = {};
  GRUPOS.forEach(function (g) {
    g[1].forEach(function (f) { FUNCOES.push({ id: f[0], nome: f[1], mes: f[2], grupo: g[0] }); PRECO[f[0]] = f[2]; NOME[f[0]] = f[1]; });
  });
  COMBOS[2].funcoes = FUNCOES.map(function (f) { return f.id; });

  // ------------------------------------------------------------------ a conta (pura, sem tela)
  function diaria(reaisMes) { return Math.floor((reaisMes * 100 + 29) / 30); }      // = cobranca._diaria
  function inteiro(x, min, max) { x = Math.floor(Number(x) || 0); return Math.max(min, Math.min(max, x)); }

  function bonus(valor) {
    var pct = 0;
    for (var i = 0; i < BONUS.length; i++) if (valor >= BONUS[i][0]) { pct = BONUS[i][1]; break; }
    var prox = null;
    for (var j = BONUS.length - 1; j >= 0; j--) if (valor < BONUS[j][0]) { prox = { falta: BONUS[j][0] - valor, pct: BONUS[j][1], a_partir: BONUS[j][0] }; break; }
    return { pct: pct, bonus: Math.floor(valor * pct / 100), proxima: prox };
  }

  function dataUTC(iso) { var p = iso.split("-"); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function hojeSP() { return iso(new Date(Date.now() - 3 * 3600 * 1000)); }           // São Paulo, sem horário de verão

  /* e = { valor (centavos), funcoes: [ids], contas_extra, usuarios_extra, leitura_hora (bool), inicio ("AAAA-MM-DD"; sem ele, hoje) }
     Devolve, em centavos: credito, bonus, pct, soma_dia (as diárias somadas), dia_funcoes (até o teto do dia), dia_extra,
     dia (o que sai por dia), mes (cobranca._custo), teto; e dias (quantos dias o crédito paga, null = nada ligado), ate (o último). */
  function simular(e) {
    var valor = inteiro(e.valor, RECARGA_MIN, RECARGA_MAX);
    var b = bonus(valor), credito = valor + b.bonus;
    var ligadas = [], vistas = {};
    (e.funcoes || []).forEach(function (f) { if (PRECO.hasOwnProperty(f) && !vistas[f]) { vistas[f] = 1; ligadas.push(f); } });
    var contas = inteiro(e.contas_extra, 0, 99), usuarios = inteiro(e.usuarios_extra, 0, 99), hora = !!e.leitura_hora;
    var soma = 0, somaMes = 0;
    ligadas.forEach(function (f) { soma += diaria(PRECO[f]); somaMes += PRECO[f] * 100; });
    var extra = contas * diaria(CAPACIDADE.conta_extra) + usuarios * diaria(CAPACIDADE.usuario_extra) + (hora ? diaria(CAPACIDADE.leitura_hora) : 0);
    var extraMes = (contas * CAPACIDADE.conta_extra + usuarios * CAPACIDADE.usuario_extra + (hora ? CAPACIDADE.leitura_hora : 0)) * 100;
    var r = {
      valor: valor, pct: b.pct, bonus: b.bonus, credito: credito, proxima: b.proxima,
      funcoes: ligadas, soma_dia: soma, dia_funcoes: Math.min(soma, TETO_DIA), dia_extra: extra,
      dia: Math.min(soma, TETO_DIA) + extra, mes: Math.min(somaMes, TETO_MES) + extraMes, soma_mes: somaMes,
      teto: soma > TETO_DIA, dias: null, ate: null, sobra: credito,
      ia: { agente: Math.floor(credito / PRECO_IA.agente), pergunte: Math.floor(credito / PRECO_IA.pergunte),
        robo: Math.floor(credito / PRECO_IA.robo), anuncio: Math.floor(credito / PRECO_IA.anuncio) }
    };
    if (!soma && !extra) return r;                     // só a base grátis: o crédito fica guardado
    var d = dataUTC(e.inicio || hojeSP()), saldo = credito, dias = 0, mes = -1, noMes = 0;
    while (dias < 200000) {
      if (d.getUTCMonth() !== mes) { mes = d.getUTCMonth(); noMes = 0; }        // o teto do mês recomeça no dia 1º
      var f = Math.max(0, Math.min(soma, TETO_DIA, TETO_MES - noMes)), total = f + extra;
      if (total > saldo) break;                        // o dia é cobrado inteiro ou nada
      saldo -= total; noMes += f; dias++;
      d.setUTCDate(d.getUTCDate() + 1);
    }
    r.dias = dias; r.sobra = saldo;
    if (dias) { d.setUTCDate(d.getUTCDate() - 1); r.ate = iso(d); }
    return r;
  }

  window.ECISimulador = {
    GRUPOS: GRUPOS, FUNCOES: FUNCOES, COMBOS: COMBOS, TETO_DIA: TETO_DIA, TETO_MES: TETO_MES, CAPACIDADE: CAPACIDADE, LIMITES: LIMITES,
    PRECO_IA: PRECO_IA, RECARGA_MIN: RECARGA_MIN, RECARGA_MAX: RECARGA_MAX, RECARGAS: RECARGAS, BONUS: BONUS,
    diaria: diaria, bonus: bonus, simular: simular
  };

  // ------------------------------------------------------------------ a tela
  var doc = document;
  function $(sel, raiz) { return (raiz || doc).querySelector(sel); }
  function $$(sel, raiz) { return Array.prototype.slice.call((raiz || doc).querySelectorAll(sel)); }
  function iniciar() {
    var caixa = $("#simulador");
    if (!caixa) return;

    function milhar(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }
    function brl(c) { return "R$ " + milhar(Math.floor(c / 100)) + "," + String(c % 100).padStart(2, "0"); }
    function brlCurto(c) { return c % 100 ? brl(c) : "R$ " + milhar(c / 100); }
    function dataBR(s) { var p = s.split("-"); return p[2] + "/" + p[1] + "/" + p[0]; }
    function lerReais(txt) {                           // aceita 1.234,56 · 1234,56 · 1234.56 → centavos
      var t = String(txt || "").replace(/[^\d,.]/g, "");
      if (!t) return null;
      if (t.indexOf(",") >= 0) t = t.replace(/\./g, "").replace(",", ".");
      else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
      var v = parseFloat(t);
      return isFinite(v) ? Math.round(v * 100) : null;
    }
    function el(tag, cls, txt) { var x = doc.createElement(tag); if (cls) x.className = cls; if (txt !== undefined) x.textContent = txt; return x; }

    // posições da barra: de R$ 10 em R$ 10 até R$ 1.000 e de R$ 50 em R$ 50 até R$ 5.000 (o começo, onde está quase todo mundo, fica largo)
    var PASSOS = [];
    for (var v = RECARGA_MIN; v <= 100000; v += 1000) PASSOS.push(v);
    for (v = 105000; v <= RECARGA_MAX; v += 5000) PASSOS.push(v);
    function posicao(valor) {
      var melhor = 0;
      for (var i = 0; i < PASSOS.length; i++) if (Math.abs(PASSOS[i] - valor) < Math.abs(PASSOS[melhor] - valor)) melhor = i;
      return melhor;
    }

    var barra = $("#sim-barra"), campo = $("#sim-campo"), aviso = $("#sim-aviso");
    barra.min = 0; barra.max = PASSOS.length - 1; barra.step = 1;
    var estado = { valor: 50000, funcoes: {}, contas_extra: 0, usuarios_extra: 0, leitura_hora: false };
    COMBOS[1].funcoes.forEach(function (f) { estado.funcoes[f] = true; });

    // atalhos de valor
    var atalhos = $("#sim-atalhos");
    RECARGAS.forEach(function (c) {
      var b = el("button", "sim-chip", brlCurto(c)); b.type = "button"; b.setAttribute("data-valor", c); b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", function () { estado.valor = c; campo.value = milhar(c / 100); atualizar(true); });
      atalhos.appendChild(b);
    });
    // marcas das faixas de bônus na trilha
    var faixas = $("#sim-faixas");
    var MARCAS = [[RECARGA_MIN, 0]].concat(BONUS.slice().reverse());
    MARCAS.forEach(function (m, i) {
      var ini = m[0];
      var s = el("span", "sim-faixa"); s.setAttribute("data-de", ini);
      s.appendChild(el("b", "", m[1] ? "+" + m[1] + "%" : "sem bônus"));
      s.appendChild(el("small", "", brlCurto(ini)));
      faixas.appendChild(s);
    });

    // as funções, por grupo
    var lista = $("#sim-funcoes");
    GRUPOS.forEach(function (g) {
      var bloco = el("div", "sim-grupo"), tit = el("p", "sim-grupo-tit", g[0]), chips = el("div", "sim-chips");
      chips.setAttribute("role", "group"); chips.setAttribute("aria-label", g[0]);
      g[1].forEach(function (f) {
        var b = el("button", "sim-f"); b.type = "button"; b.setAttribute("data-f", f[0]);
        b.appendChild(el("span", "sim-f-nome", f[1]));
        b.appendChild(el("span", "sim-f-preco", "R$ " + f[2]));
        b.setAttribute("aria-label", f[1] + ", R$ " + f[2] + " por mês");
        b.addEventListener("click", function () { estado.funcoes[f[0]] = !estado.funcoes[f[0]]; atualizar(); });
        chips.appendChild(b);
      });
      bloco.appendChild(tit); bloco.appendChild(chips); lista.appendChild(bloco);
    });

    // atalhos de combinação
    var combos = $("#sim-combos");
    COMBOS.forEach(function (c) {
      var b = el("button", "sim-chip combo", c.nome); b.type = "button"; b.setAttribute("data-combo", c.id); b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", function () { estado.funcoes = {}; c.funcoes.forEach(function (f) { estado.funcoes[f] = true; }); atualizar(); });
      combos.appendChild(b);
    });
    var limpar = el("button", "sim-chip limpar", "Nenhuma"); limpar.type = "button"; limpar.setAttribute("data-combo", "nenhuma");
    limpar.addEventListener("click", function () { estado.funcoes = {}; atualizar(); });
    combos.appendChild(limpar);

    // capacidade extra: contadores e a leitura de hora em hora
    $$("[data-conta]", caixa).forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.getAttribute("data-conta"), passo = +b.getAttribute("data-passo");
        estado[k] = Math.max(0, Math.min(20, estado[k] + passo)); atualizar();
      });
    });
    var hora = $("#sim-hora");
    hora.addEventListener("click", function () { estado.leitura_hora = !estado.leitura_hora; atualizar(); });
    $("#sim-preco-conta").textContent = "R$ " + CAPACIDADE.conta_extra + "/mês cada";
    $("#sim-preco-usuario").textContent = "R$ " + CAPACIDADE.usuario_extra + "/mês cada";
    $("#sim-preco-hora").textContent = "R$ " + CAPACIDADE.leitura_hora + "/mês";

    // a barra e o campo
    barra.addEventListener("input", function () { estado.valor = PASSOS[+barra.value]; campo.value = milhar(estado.valor / 100); atualizar(); });
    campo.addEventListener("input", function () {
      var c = lerReais(campo.value);
      aviso.hidden = c === null || (c >= RECARGA_MIN && c <= RECARGA_MAX);
      if (c === null) return;
      estado.valor = Math.max(RECARGA_MIN, Math.min(RECARGA_MAX, c));
      atualizar(true);
    });
    campo.addEventListener("blur", function () {
      campo.value = estado.valor % 100 ? brl(estado.valor).slice(3) : milhar(estado.valor / 100); aviso.hidden = true;
    });
    campo.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); campo.blur(); } });

    function escolhidas() { return FUNCOES.filter(function (f) { return estado.funcoes[f.id]; }).map(function (f) { return f.id; }); }
    function mesmo(a, b) { return a.length === b.length && a.every(function (x) { return b.indexOf(x) >= 0; }); }
    function txt(sel, t) { $(sel, caixa).textContent = t; }
    function dias(n) { return milhar(n) + (n === 1 ? " dia" : " dias"); }
    function meses(n) {
      if (n < 45) return "";
      if (n < 730) { var m = Math.round(n / 30.4 * 2) / 2, i = Math.floor(m); return "≈ " + i + (i < 2 ? " mês" : " meses") + (m > i ? " e meio" : ""); }
      return "≈ " + Math.floor(n / 365) + " anos";
    }

    function atualizar(doCampo) {
      var fs = escolhidas();
      var r = simular({ valor: estado.valor, funcoes: fs, contas_extra: estado.contas_extra, usuarios_extra: estado.usuarios_extra, leitura_hora: estado.leitura_hora });
      if (!doCampo || doc.activeElement !== campo) campo.value = r.valor % 100 ? brl(r.valor).slice(3) : milhar(r.valor / 100);
      barra.value = posicao(r.valor);
      barra.style.setProperty("--p", (100 * barra.value / (PASSOS.length - 1)).toFixed(2) + "%");
      barra.setAttribute("aria-valuetext", brlCurto(r.valor));
      $$("[data-valor]", atalhos).forEach(function (b) { b.setAttribute("aria-pressed", String(+b.getAttribute("data-valor") === r.valor)); });

      // crédito e bônus
      txt("#sim-credito", brl(r.credito));
      txt("#sim-conta", r.bonus ? "Você coloca " + brlCurto(r.valor) + " e ganha " + brl(r.credito) : "Você coloca " + brlCurto(r.valor) + ": sem bônus nesta faixa");
      var selo = $("#sim-selo-bonus", caixa);
      selo.hidden = !r.bonus; selo.textContent = "+" + r.pct + "% · " + brl(r.bonus);
      $$(".sim-faixa", faixas).forEach(function (s, i) {
        var de = +s.getAttribute("data-de"), ate = i + 1 < MARCAS.length ? MARCAS[i + 1][0] : Infinity;
        s.classList.toggle("on", r.valor >= de && r.valor < ate);
        s.classList.toggle("passou", r.valor >= ate);
      });
      txt("#sim-falta", r.proxima ? "Mais " + brl(r.proxima.falta) + " e ganha +" + r.proxima.pct + "%" : "Bônus máximo da faixa: +" + r.pct + "%");
      $("#sim-falta", caixa).classList.toggle("max", !r.proxima);

      // custo por dia e duração
      var nada = r.dias === null;
      caixa.classList.toggle("sem-nada", nada);
      txt("#sim-n", fs.length + (fs.length === 1 ? " função" : " funções"));
      txt("#sim-dia", brl(r.dia));
      txt("#sim-mes", brlCurto(r.mes));
      var soma = $("#sim-soma", caixa);
      soma.hidden = !r.teto; soma.textContent = brl(r.soma_dia + r.dia_extra);
      $("#sim-teto", caixa).hidden = !r.teto;
      var ex = $("#sim-extra", caixa);
      ex.hidden = !r.dia_extra; ex.textContent = "inclui " + brl(r.dia_extra) + "/dia de capacidade extra (fora do teto)";
      if (nada) {
        txt("#sim-dura", "Só a base grátis");
        txt("#sim-ate", "Nada pago ligado: o crédito fica guardado e não vence.");
        txt("#sim-meses", "");
      } else {
        txt("#sim-dura", dias(r.dias));
        txt("#sim-ate", r.dias ? "até " + dataBR(r.ate) + ", mais ou menos" : "o crédito não cobre um dia");
        txt("#sim-meses", meses(r.dias));
      }
      // IA por uso
      ["agente", "pergunte", "robo", "anuncio"].forEach(function (k) { txt('[data-ia-n="' + k + '"]', milhar(r.ia[k])); });

      // funções e atalhos
      $$(".sim-f", lista).forEach(function (b) { b.setAttribute("aria-pressed", String(!!estado.funcoes[b.getAttribute("data-f")])); });
      $$("[data-combo]", combos).forEach(function (b) {
        var id = b.getAttribute("data-combo"), c = COMBOS.filter(function (x) { return x.id === id; })[0];
        b.setAttribute("aria-pressed", String(c ? mesmo(c.funcoes, fs) : fs.length === 0));
      });
      $$(".sim-grupo", lista).forEach(function (g) { g.classList.toggle("tem", !!$('.sim-f[aria-pressed="true"]', g)); });
      // capacidade extra
      txt("#sim-contas", String(estado.contas_extra)); txt("#sim-usuarios", String(estado.usuarios_extra));
      $$("[data-conta]", caixa).forEach(function (b) {
        var k = b.getAttribute("data-conta"), passo = +b.getAttribute("data-passo");
        b.disabled = passo < 0 ? estado[k] <= 0 : estado[k] >= 20;
      });
      hora.setAttribute("aria-pressed", String(estado.leitura_hora));

      // placar do celular
      $("#sim-placar-dura").textContent = nada ? "só a base grátis" : dias(r.dias);
      $("#sim-placar-dia").textContent = brl(r.dia) + "/dia";
    }

    // "?": explica sem poluir a tela (o mesmo jeito da calculadora)
    var aberto = null;
    function fecharDica() {
      if (!aberto) return;
      aberto.setAttribute("aria-expanded", "false");
      $("#" + aberto.getAttribute("aria-controls")).hidden = true;
      aberto = null;
    }
    $$("button.sim-q", caixa).forEach(function (b) {
      b.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var era = aberto === b;
        fecharDica();
        if (era) return;
        $("#" + b.getAttribute("aria-controls")).hidden = false;
        b.setAttribute("aria-expanded", "true");
        aberto = b;
      });
    });
    doc.addEventListener("click", function (ev) { if (aberto && !ev.target.closest(".sim-dica")) fecharDica(); });
    doc.addEventListener("keydown", function (ev) { if (ev.key === "Escape") fecharDica(); });

    // no celular, um placar embaixo enquanto o simulador está na tela e o resultado não
    if ("IntersectionObserver" in window) {
      var placar = $("#sim-placar"), vistos = {};
      var obs = new IntersectionObserver(function (itens) {
        itens.forEach(function (i) { vistos[i.target.id] = i.isIntersecting; });
        placar.classList.toggle("ver", !!vistos["sim-funcoes"] && !vistos["sim-resultado"]);
      });
      obs.observe($("#sim-funcoes")); obs.observe($("#sim-resultado"));
    }

    campo.value = milhar(estado.valor / 100);
    atualizar();
    caixa.classList.add("pronto");
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
