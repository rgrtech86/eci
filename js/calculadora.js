/* Calculadora "Quanto sobra da sua venda" (site/calculadora.html).
 *
 * Tudo roda no navegador: nada é enviado a servidor, sem cookie, sem guardar nada.
 *
 * A CONTA é a mesma do ECI:
 *  - cada regra de taxa tem a forma do Sismógrafo de Regras (backend/regras_taxas.py): "percentual" (% do preço, teto opcional),
 *    "fixa_por_faixa" (R$ por unidade pela faixa de preço; vale a primeira faixa em que preço < até) e "limite_preco";
 *    taxaUnidade() abaixo é a mesma função que regras_taxas.taxa_unidade();
 *  - sobra por unidade = preço − (tarifa fixa + comissão % × preço) − frete do vendedor − imposto % × preço − custo
 *    (a fórmula de backend/piso.py, lucro_un).
 * Cada linha é arredondada ao centavo (meio centavo sobe) e a sobra é o preço menos as linhas arredondadas, em centavos inteiros:
 * as linhas da tela sempre fecham com a sobra. testes/calculadora_site_test.py confere com o Python, centavo a centavo.
 *
 * Os VALORES: o código do ECI não guarda taxa de marketplace (ele lê a tarifa de cada pedido); só o limite de R$ 79 do frete
 * grátis do ML está no código (regras_taxas.PARTIDA, ml.frete_gratis). Os demais valores abaixo foram conferidos nas páginas
 * OFICIAIS em 20/12/2026, com fonte e data, como pede o Sismógrafo:
 *  - Shopee: Política de Comissão para vendedores CNPJ e CPF (Centro de Educação do Vendedor, atualizada em 01/10/2026);
 *  - Mercado Livre: tarifa de venda (Central de aprendizagem, "Como funcionam as taxas") e a tabela "Custos dos Envios"
 *    (Ajuda 40538: Full, Coleta e Agências; reputação verde, MercadoLíder ou sem reputação). Antes vinham de blogs, e a tarifa
 *    fixa do ML estava errada em duas faixas (R$ 6,55 e R$ 7,75; o certo, para item até 0,3 kg, é R$ 6,85 e R$ 8,15).
 * Ao mudar uma regra, troque aqui, na tabela e nos "?" da página e em testes/calculadora_site_test.py.
 */
(function () {
  "use strict";

  var REGRAS = {
    versao: "dez/2026",
    lida_em: "2026-12-20",
    ml: {
      frete_gratis: { chave: "ml.frete_gratis", forma: "limite_preco", parametros: { limite: 79.0 },
        fonte: "código do ECI (backend/regras_taxas.py, ml.frete_gratis)" },
      comissao: {
        "Clássico": { chave: "ml.comissao.classico", forma: "percentual", parametros: { pct: 14.0, teto: null },
          fonte: "https://vendedores.mercadolivre.com.br/nota/como-funcionam-as-taxas-do-mercado-livre",
          nota: "Muda por categoria (cerca de 10% a 14%). Padrão: o mais alto da faixa, para não prometer lucro a mais." },
        "Premium": { chave: "ml.comissao.premium", forma: "percentual", parametros: { pct: 19.0, teto: null },
          fonte: "https://vendedores.mercadolivre.com.br/nota/como-funcionam-as-taxas-do-mercado-livre",
          nota: "Muda por categoria (cerca de 15% a 19%). Padrão: o mais alto da faixa, para não prometer lucro a mais." }
      },
      tarifa_fixa: { chave: "ml.tarifa_fixa", forma: "fixa_por_faixa", vigencia: "2026-03-02",
        parametros: { faixas: [{ ate: 19.0, valor: 5.65 }, { ate: 49.0, valor: 6.85 }, { ate: 79.0, valor: 8.15 }, { ate: null, valor: 0.0 }] },
        metade_abaixo_de: 19.0,   // abaixo de R$ 19, o custo é no máximo metade do preço (nota * da tabela oficial)
        nota: "Abaixo de R$ 79 o custo por unidade muda com o peso e o tamanho (cobrado mesmo se o comprador paga o envio). Valores de item até 0,3 kg, Full, Coleta e Agências, reputação verde, MercadoLíder ou sem reputação.",
        fonte: "https://www.mercadolivre.com.br/ajuda/40538" }
    },
    shopee: {
      vigencia: "2026-10-01",
      comissao_pct: { chave: "shopee.comissao", forma: "fixa_por_faixa",
        parametros: { faixas: [{ ate: 80.0, valor: 20.0 }, { ate: null, valor: 14.0 }] } },
      taxa_fixa: { chave: "shopee.taxa_fixa", forma: "fixa_por_faixa",
        parametros: { faixas: [{ ate: 80.0, valor: 4.5 }, { ate: 100.0, valor: 16.0 }, { ate: 200.0, valor: 20.0 }, { ate: null, valor: 26.0 }] } },
      metade_abaixo_de: 9.0,      // abaixo de R$ 9, a taxa fixa é no máximo metade do preço (CNPJ)
      extra_cpf_volume: 3.0,      // CPF com mais de 450 pedidos em 90 dias: + R$ 3 por item
      fonte: "https://seller.shopee.com.br/edu/article/26839/Comissao-para-vendedores-CNPJ-e-CPF-em-2026"
    }
  };

  // ------------------------------------------------------------------ a conta (pura, sem tela)
  function taxaUnidade(forma, p, preco) {          // = regras_taxas.taxa_unidade
    if (forma === "percentual") {
      var v = preco * p.pct / 100.0;
      return (p.teto !== null && p.teto !== undefined) ? Math.min(v, p.teto) : v;
    }
    if (forma === "fixa_por_faixa") {
      for (var i = 0; i < p.faixas.length; i++) {
        var f = p.faixas[i];
        if (f.ate === null || preco < f.ate) return f.valor;
      }
      return 0.0;
    }
    return 0.0;
  }

  function cent(x) { return Math.floor(x * 100 + 0.5 + 1e-7); }        // reais → centavos inteiros (meio centavo sobe)
  function margem(sobraC, precoC) { return precoC > 0 ? Math.floor(sobraC * 1000 / precoC + 0.5 + 1e-9) / 10 : null; }
  function num(x, padrao) { return (typeof x === "number" && isFinite(x)) ? x : padrao; }

  function fechar(canal, precoC, linhas) {
    var sobraC = precoC;
    for (var k in linhas) sobraC -= linhas[k];
    linhas.sobra = sobraC;
    linhas.margem = margem(sobraC, precoC);
    linhas.canal = canal;
    return linhas;
  }

  /* e = { preco, custo, imposto_pct,
           ml: { tipo: "Clássico"|"Premium", pct (opcional), fixa (opcional, R$), frete },
           shopee: { cpf_volume: bool, frete } }
     Devolve, por canal, os valores em CENTAVOS inteiros: comissao, fixa, frete, imposto, custo, sobra; margem em % (1 casa) e o que foi usado. */
  function calcular(e) {
    var preco = Math.max(0, num(e.preco, 0)), custo = Math.max(0, num(e.custo, 0)), imp = Math.max(0, num(e.imposto_pct, 0));
    var precoC = cent(preco), impostoC = cent(taxaUnidade("percentual", { pct: imp, teto: null }, preco)), custoC = cent(custo);
    var m = e.ml || {}, s = e.shopee || {};

    // Mercado Livre
    var tipo = m.tipo === "Premium" ? "Premium" : "Clássico";
    var pctMl = num(m.pct, REGRAS.ml.comissao[tipo].parametros.pct);
    var acima = preco >= REGRAS.ml.frete_gratis.parametros.limite;
    var fixaMl = num(m.fixa, null);
    if (fixaMl === null || acima) {
      fixaMl = taxaUnidade("fixa_por_faixa", REGRAS.ml.tarifa_fixa.parametros, preco);
      if (preco < REGRAS.ml.tarifa_fixa.metade_abaixo_de) fixaMl = Math.min(fixaMl, preco / 2);
    }
    var ml = fechar("Mercado Livre", precoC, {
      comissao: cent(taxaUnidade("percentual", { pct: pctMl, teto: null }, preco)),
      fixa: cent(fixaMl),
      frete: acima ? cent(Math.max(0, num(m.frete, 0))) : 0,
      imposto: impostoC, custo: custoC
    });
    ml.pct = pctMl; ml.tipo = tipo; ml.frete_gratis = acima;

    // Shopee
    var pctSh = taxaUnidade("fixa_por_faixa", REGRAS.shopee.comissao_pct.parametros, preco);
    var fixaSh = taxaUnidade("fixa_por_faixa", REGRAS.shopee.taxa_fixa.parametros, preco);
    if (preco < REGRAS.shopee.metade_abaixo_de) fixaSh = Math.min(fixaSh, preco / 2);
    if (s.cpf_volume) fixaSh += REGRAS.shopee.extra_cpf_volume;
    var sh = fechar("Shopee", precoC, {
      comissao: cent(taxaUnidade("percentual", { pct: pctSh, teto: null }, preco)),
      fixa: cent(fixaSh),
      frete: cent(Math.max(0, num(s.frete, 0))),
      imposto: impostoC, custo: custoC
    });
    sh.pct = pctSh; sh.cpf_volume = !!s.cpf_volume;

    return { preco: precoC, ml: ml, shopee: sh };
  }

  window.ECICalc = { REGRAS: REGRAS, taxaUnidade: taxaUnidade, calcular: calcular };

  // ------------------------------------------------------------------ a tela
  var d = document;
  function $(sel, raiz) { return (raiz || d).querySelector(sel); }
  function $$(sel, raiz) { return Array.prototype.slice.call((raiz || d).querySelectorAll(sel)); }
  if (!$("#calc")) return;

  function lerNumero(txt) {                          // aceita 1.234,56 · 1234,56 · 1234.56
    var t = String(txt || "").replace(/[^\d,.\-]/g, "");
    if (!t) return null;
    if (t.indexOf(",") >= 0) t = t.replace(/\./g, "").replace(",", ".");
    var v = parseFloat(t);
    return isFinite(v) ? v : null;
  }
  function milhar(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }
  function brl(c) {                                  // centavos → "R$ 1.234,56"
    var neg = c < 0, a = Math.abs(c);
    return (neg ? "−" : "") + "R$ " + milhar(Math.floor(a / 100)) + "," + String(a % 100).padStart(2, "0");
  }
  function pctTxt(v) { return (v === null ? "–" : String(v.toFixed(1)).replace(".", ",") + "%"); }
  function pctCurto(v) { return String(Math.round(v * 100) / 100).replace(".", ","); }

  var tipoMl = "Clássico", cpfVolume = false;
  function valor(id) { return lerNumero($("#" + id).value); }

  function entrada() {
    return {
      preco: valor("f-preco"), custo: valor("f-custo"), imposto_pct: valor("f-imposto"),
      ml: { tipo: tipoMl, pct: valor("f-ml-pct"), fixa: valor("f-ml-fixa"), frete: valor("f-ml-frete") },
      shopee: { cpf_volume: cpfVolume, frete: valor("f-sh-frete") }
    };
  }

  var PARTES = ["comissao", "fixa", "frete", "imposto", "custo", "sobra"];

  function pintar(card, r, precoC) {
    var c = $(card);
    ["comissao", "fixa", "frete", "imposto", "custo"].forEach(function (k) {
      $('[data-v="' + k + '"]', c).textContent = (r[k] > 0 ? "−" : "") + brl(r[k]);
    });
    $('[data-v="sobra"]', c).textContent = brl(r.sobra);
    $('[data-v="tipo"]', c).textContent = r.canal === "Shopee" ? (r.cpf_volume ? "CPF +450" : "") : r.tipo;
    $('[data-v="margem"]', c).textContent = pctTxt(r.margem);
    $('[data-v="pct"]', c).textContent = pctCurto(r.pct) + "%";
    c.classList.toggle("prejuizo", r.sobra < 0);
    // barra: de que é feito o preço
    var barra = $(".barra", c), total = Math.max(precoC, 1);
    PARTES.forEach(function (k) {
      var seg = $('[data-b="' + k + '"]', barra);
      var v = Math.max(0, r[k]);
      seg.style.width = (precoC > 0 ? (100 * v / total) : 0) + "%";
    });
  }

  function atualizar() {
    var e = entrada();
    var preco = e.preco || 0;
    var r = calcular(e);
    var acima = r.ml.frete_gratis;
    // frete do ML só conta a partir do limite do frete grátis
    var fML = $("#f-ml-frete");
    fML.disabled = !acima;
    $("#campo-ml-frete").classList.toggle("apagado", !acima);
    $("#ml-frete-dica").textContent = acima ? "você paga o frete grátis" : "abaixo de R$ 79 o comprador paga";
    // a tarifa fixa do ML só existe abaixo de R$ 79
    $("#f-ml-fixa").disabled = acima;
    $("#campo-ml-fixa").classList.toggle("apagado", acima);
    var fixaTab = taxaUnidade("fixa_por_faixa", REGRAS.ml.tarifa_fixa.parametros, preco);
    if (preco < REGRAS.ml.tarifa_fixa.metade_abaixo_de) fixaTab = Math.min(fixaTab, preco / 2);
    $("#f-ml-fixa").placeholder = acima ? "0,00" : brl(cent(fixaTab)).replace("R$ ", "");
    $("#f-ml-pct").placeholder = pctCurto(REGRAS.ml.comissao[tipoMl].parametros.pct);

    var vazio = !(preco > 0);
    $("#resultado").classList.toggle("vazio", vazio);
    pintar("#r-ml", r.ml, r.preco);
    pintar("#r-sh", r.shopee, r.preco);
    $("#r-ml .linha-frete small").textContent = acima ? "" : "comprador paga";
    var avisoFrete = acima && !(e.ml.frete > 0);
    $("#r-ml .sem-frete").hidden = !avisoFrete || vazio;

    // a faixa de preço em uso nas tabelas de referência
    $$("#regras table").forEach(function (t) {
      var achou = false;
      $$("tr", t).forEach(function (tr) {
        var ate = tr.getAttribute("data-ate"), dentro = !vazio && !achou && (ate === "" || preco < parseFloat(ate));
        if (dentro) achou = true;
        tr.classList.toggle("agora", dentro);
      });
    });
    // placar do celular
    $('#placar [data-p="ml"]').textContent = brl(r.ml.sobra);
    $('#placar [data-p="shopee"]').textContent = brl(r.shopee.sobra);

    // quem deixa mais
    var dif = r.ml.sobra - r.shopee.sobra;
    $("#r-ml").classList.toggle("vence", !vazio && dif > 0);
    $("#r-sh").classList.toggle("vence", !vazio && dif < 0);
    var vered = $("#veredito");
    if (vazio) vered.textContent = "Digite o preço de venda para ver a conta.";
    else if (dif === 0) vered.textContent = "Os dois deixam o mesmo valor por venda.";
    else vered.textContent = (dif > 0 ? "No Mercado Livre" : "Na Shopee") + " sobra " + brl(Math.abs(dif)) + " a mais por venda.";
  }

  $("#calc").addEventListener("submit", function (ev) { ev.preventDefault(); });
  // campos: recalcula a cada tecla
  $$("#calc input").forEach(function (i) { i.addEventListener("input", atualizar); });
  // ao sair do campo de reais, mostra com 2 casas
  $$("#calc input[data-reais]").forEach(function (i) {
    i.addEventListener("blur", function () {
      var v = lerNumero(i.value);
      if (v !== null && v >= 0) i.value = brl(cent(v)).replace("R$ ", "");
    });
  });

  function grupo(sel, aoEscolher) {
    $$(sel + " button").forEach(function (b) {
      b.addEventListener("click", function () {
        $$(sel + " button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        aoEscolher(b.getAttribute("data-op"));
        atualizar();
      });
    });
  }
  grupo("#op-ml", function (v) { tipoMl = v; $("#f-ml-pct").value = ""; });
  grupo("#op-sh", function (v) { cpfVolume = v === "cpf450"; });

  // "?" : explica sem poluir a tela
  var aberto = null;
  function fecharDica() {
    if (!aberto) return;
    aberto.setAttribute("aria-expanded", "false");
    $("#" + aberto.getAttribute("aria-controls")).hidden = true;
    aberto = null;
  }
  $$("button.q").forEach(function (b) {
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
  d.addEventListener("click", function (ev) { if (aberto && !ev.target.closest(".dica")) fecharDica(); });
  d.addEventListener("keydown", function (ev) { if (ev.key === "Escape") fecharDica(); });

  // no celular, o placar aparece só enquanto a conta completa está fora da tela
  if ("IntersectionObserver" in window) {
    var placar = $("#placar"), vistos = {};
    var obs = new IntersectionObserver(function (itens) {
      itens.forEach(function (i) { vistos[i.target.id] = i.isIntersecting; });
      placar.classList.toggle("ver", !!vistos.calc && !vistos.resultado);
    });
    obs.observe($("#calc")); obs.observe($("#resultado"));
  }

  atualizar();
})();
