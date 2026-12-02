(function () {
  'use strict';

  var SITE = window.SITE || {};
  // ?demo=1 mostra a página com conteúdo de EXEMPLO (só para ver o layout; o Pix fica desligado)
  var DEMO = /[?&]demo=1(&|$)/.test(window.location.search);
  if (DEMO) {
    var ph = function (t) {
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#F3D9DC"/><text x="300" y="320" font-family="sans-serif" font-size="56" fill="#C8102E" text-anchor="middle">' + t + '</text></svg>');
    };
    SITE = Object.assign({}, SITE, {
      confianca: ['CNPJ informado', 'Doação via Pix', 'Atendimento no WhatsApp'],
      organizacao: { razaoSocial: 'Razão social de exemplo', cnpj: '00.000.000/0001-00', whatsapp: '11999999999', email: 'exemplo@exemplo.com', endereco: 'Rua de Exemplo, 123 - Cidade/UF', instagram: 'https://instagram.com/' },
      pix: { chave: 'exemplo@exemplo.com', tipo: 'E-mail', recebedor: 'Nome de exemplo' },
      campanhas: [{ id: 'ex1', titulo: 'Campanha de exemplo 1', categoria: 'Animais', historia: 'Texto de exemplo da história da campanha.\nSegundo parágrafo de exemplo.', foto: ph('FOTO'), meta: 5000, arrecadado: 1200 }, { id: 'ex2', titulo: 'Campanha de exemplo 2', categoria: 'Animais', foto: ph('FOTO'), meta: 3000, arrecadado: 450 }],
      fotos: [{ src: ph('FOTO 1'), legenda: 'Legenda de exemplo' }, { src: ph('FOTO 2'), legenda: 'Legenda de exemplo' }, { src: ph('FOTO 3') }, { src: ph('FOTO 4') }],
      videos: [{ arquivo: 'videos/exemplo.mp4', nome: 'Nome de exemplo', subtitulo: 'Cargo ou abrigo', detalhe: 'Cidade, UF' }, { arquivo: 'videos/exemplo.mp4', nome: 'Nome de exemplo', subtitulo: 'Cargo ou abrigo' }],
      abrigos: [{ nome: 'Abrigo de exemplo', local: 'Cidade, UF', texto: 'Texto de exemplo.' }, { nome: 'Abrigo de exemplo', local: 'Cidade, UF', texto: 'Texto de exemplo.' }],
      custos: [{ item: 'Ração (exemplo)', valor: 1000 }, { item: 'Veterinário (exemplo)', valor: 800 }],
      atualizacoes: [{ quando: 'Mês/Ano', titulo: 'Atualização de exemplo', texto: 'Texto de exemplo.' }],
      depoimentos: [{ nome: 'Nome de exemplo', cargo: 'Cargo', texto: 'Depoimento de exemplo.' }]
    });
    var bn = document.createElement('div');
    bn.textContent = 'MODO EXEMPLO: tudo aqui é de mentira, só para ver o layout. Preencha o public/config.js e abra a página sem ?demo=1. O Pix está desligado neste modo.';
    bn.style.cssText = 'background:#141414;color:#fff;font:700 13px/1.4 system-ui,sans-serif;padding:8px 14px;text-align:center;position:relative;z-index:5';
    document.body.insertBefore(bn, document.body.firstChild);
  }
  var ORG = SITE.organizacao || {};
  var PIX = SITE.pix || {};
  var POLL_MS = 3000;
  var POLL_MAX_MS = 30 * 60 * 1000; // para de consultar depois de 30 min
  var IDLE_MOBILE_MS = 25000; // celular: popup após 25 s parado, com valor escolhido
  var MIN_TIME_ON_PAGE_MS = 8000; // não mostra o popup nos primeiros 8 s
  var ALL_AMOUNTS = [20, 30, 50, 75, 100, 150, 200, 250, 300];

  var $ = function (id) { return document.getElementById(id); };
  var digits = function (v) { return String(v || '').replace(/\D/g, ''); };
  var brl = function (n) { return 'R$ ' + n.toFixed(2).replace('.', ','); };
  var brl2 = function (n) { return 'R$ ' + n.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  var brl0 = function (n) { return 'R$ ' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };

  // guarda simples no navegador (pode estar bloqueado: nunca quebra a página)
  function sget(k) { try { return window.sessionStorage.getItem(k); } catch (e) { return null; } }
  function sset(k, v) { try { window.sessionStorage.setItem(k, v); } catch (e) {} }

  // constrói elementos sem innerHTML (conteúdo do config.js entra sempre como texto)
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'class') e.className = attrs[k];
      else e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function icon(id, size) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('width', size || 18); s.setAttribute('height', size || 18); s.setAttribute('aria-hidden', 'true');
    var u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    u.setAttribute('href', '#' + id);
    s.appendChild(u);
    return s;
  }
  // só links http(s) ou relativos (bloqueia javascript: etc.)
  function safeUrl(u) {
    u = String(u || '').trim();
    if (!u) return '';
    if (/^https?:\/\//i.test(u) || /^data:image\//i.test(u) || !/^[a-z][a-z0-9+.-]*:/i.test(u)) return u;
    return '';
  }
  function copyText(text, done) {
    var fallback = function () {
      var t = document.createElement('textarea');
      t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(t); done();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  }

  var cfg = { min: 20, max: 300, mensalExigeCpf: true };

  /* =========================================================
     Conteúdo vindo do config.js (seção vazia não aparece)
     ========================================================= */
  function renderStatic() {
    var nome = SITE.nome || 'Patinhas de Esperança';
    ['brand-name', 'ft-nome', 'ft-nome2'].forEach(function (id) { $(id).textContent = nome; });
    $('ft-ano').textContent = new Date().getFullYear();
    if (SITE.slogan) { $('slogan').textContent = SITE.slogan; $('missao-s').textContent = SITE.slogan; }
    else { $('slogan').hidden = true; }
    if (SITE.missao) { $('missao-t').textContent = SITE.missao; $('ft-missao').textContent = SITE.missao; $('missao').hidden = false; }
    document.title = nome + (SITE.slogan ? ' · ' + SITE.slogan : '');
    buildPaws();

    // faixa de confiança
    var tr = $('trust');
    (SITE.confianca || []).forEach(function (t) {
      if (t) tr.appendChild(h('li', {}, [icon('i-check', 16), t]));
    });
    tr.hidden = !tr.children.length;
    $('trustband').hidden = tr.hidden;

    // números ao lado da meta
    var stats = $('stats');
    (SITE.numeros || []).forEach(function (n) {
      if (!n || !n.valor) return;
      stats.appendChild(h('div', { class: 'stat' }, [h('b', { text: n.valor }), h('span', { text: n.rotulo || '' })]));
    });
    stats.hidden = !stats.children.length;
    if (!stats.hidden) $('goalcard').hidden = false;

    renderOrg();
    renderPixDireto();
    renderCarousel('abrigos', 'abrigos-track', SITE.abrigos, function (a) {
      return h('article', { class: 'slide' }, [
        photo(a.foto, a.nome),
        h('div', { class: 'bd' }, [h('h3', { text: a.nome || '' }), a.local ? h('p', { class: 'loc', text: a.local }) : null, a.texto ? h('p', { text: a.texto }) : null])
      ]);
    });
    renderCarousel('depoimentos', 'dep-track', SITE.depoimentos, function (d) {
      return h('article', { class: 'slide quote' }, [
        d.foto ? photo(d.foto, d.nome) : null,
        h('div', { class: 'bd' }, [h('p', { text: '“' + (d.texto || '') + '”' }),
          h('div', { class: 'who' }, [d.nome || '', d.cargo ? h('span', { text: d.cargo }) : null])])
      ]);
    });
    renderCarousel('videos', 'vid-track', SITE.videos, function (v) {
      var src = safeUrl(v.arquivo);
      if (!src) return null;
      var vid = h('video', { src: src, preload: 'metadata', playsinline: '', 'aria-label': 'Vídeo: ' + (v.nome || '') });
      if (safeUrl(v.capa)) vid.setAttribute('poster', safeUrl(v.capa));
      var box = h('div', { class: 'vbox' }, [vid]);
      var play = h('button', { type: 'button', class: 'vplay', 'aria-label': 'Assistir vídeo' }, [h('span', {}, [icon('i-play', 26)])]);
      box.appendChild(play);
      play.addEventListener('click', function () {
        document.querySelectorAll('.vbox video').forEach(function (o) { if (o !== vid) o.pause(); });
        vid.controls = true; box.classList.add('playing');
        var p = vid.play(); if (p && p.catch) p.catch(function () {});
      });
      vid.addEventListener('pause', function () { if (vid.ended || vid.currentTime === 0) { box.classList.remove('playing'); vid.controls = false; } });
      vid.addEventListener('ended', function () { box.classList.remove('playing'); vid.controls = false; });
      return h('article', { class: 'slide vid' }, [box, h('div', { class: 'bd' }, [h('h3', { text: v.nome || '' }),
        v.subtitulo ? h('p', { class: 'loc', text: v.subtitulo }) : null, v.detalhe ? h('p', { class: 'det', text: v.detalhe }) : null])]);
    });
    renderCampaigns();
    renderGallery();
    renderCustos();
    renderTimeline();
    renderFooter();
    renderFaq();
  }

  // patinhas vermelhas que aparecem e somem no fundo
  function buildPaws() {
    var box = $('paws');
    var spots = [[6,8],[22,24],[41,6],[63,14],[84,9],[12,44],[33,58],[55,40],[76,52],[92,36],[5,78],[27,88],[48,74],[69,86],[90,80],[16,62]];
    spots.forEach(function (p, i) {
      var d = h('div', { class: 'paw' }, [icon('i-paw', '100%')]);
      d.style.setProperty('--x', p[0] + '%'); d.style.setProperty('--y', p[1] + '%');
      d.style.setProperty('--s', (34 + (i * 13) % 34) + 'px');
      d.style.setProperty('--r', ((i * 47) % 70 - 35) + 'deg');
      d.style.setProperty('--d', (7 + (i * 3) % 6) + 's');
      d.style.setProperty('--dl', '-' + ((i * 1.7) % 9).toFixed(1) + 's');
      box.appendChild(d);
    });
  }

  function photo(src, name) {
    var ph = h('div', { class: 'ph' });
    var u = safeUrl(src);
    if (u) { var im = h('img', { src: u, alt: name || '', loading: 'lazy' }); ph.appendChild(im); }
    else ph.textContent = String(name || '?').trim().charAt(0).toUpperCase();
    return ph;
  }

  function linkCard(ic, title, main, linkText, href) {
    var u = safeUrl(href);
    return h('div', { class: 'card' }, [
      h('h3', {}, [icon(ic, 18), title]),
      main ? h('p', { text: main }) : null,
      u ? h('a', { href: u, target: '_blank', rel: 'noopener', text: linkText }) : null
    ]);
  }

  function renderOrg() {
    var box = $('org');
    var cnpjDoc = safeUrl(ORG.cnpjDocumento);
    if (ORG.cnpj || ORG.razaoSocial || cnpjDoc) {
      box.appendChild(h('div', { class: 'card wide' }, [
        h('h3', {}, [icon('i-doc', 18), 'Cadastro da organização']),
        ORG.razaoSocial ? h('p', { text: ORG.razaoSocial }) : null,
        ORG.cnpj ? h('p', { text: 'CNPJ ' + ORG.cnpj }) : null,
        cnpjDoc ? h('a', { href: cnpjDoc, target: '_blank', rel: 'noopener', text: 'Ver documento' }) : null
      ]));
    }
    var wa = digits(ORG.whatsapp);
    if (wa) {
      if (wa.length <= 11) wa = '55' + wa;
      box.appendChild(linkCard('i-chat', 'WhatsApp', digits(ORG.whatsapp), 'Falar no WhatsApp', 'https://wa.me/' + wa));
    }
    if (ORG.email) box.appendChild(linkCard('i-mail', 'E-mail', ORG.email, 'Enviar e-mail', 'mailto:' + ORG.email));
    if (ORG.endereco) box.appendChild(h('div', { class: 'card wide' }, [
      h('h3', {}, [icon('i-pin', 18), 'Endereço']), h('p', { text: ORG.endereco }),
      safeUrl(ORG.enderecoLink) ? h('a', { href: safeUrl(ORG.enderecoLink), target: '_blank', rel: 'noopener', text: 'Ver localização' }) : null
    ]));
    if (ORG.instagram) box.appendChild(linkCard('i-heart', 'Instagram', '', 'Ver perfil', ORG.instagram));
    if (ORG.facebook) box.appendChild(linkCard('i-heart', 'Facebook', '', 'Ver página', ORG.facebook));
    var any = box.children.length > 0;
    $('transparencia').hidden = !any;
    $('nav-transp').hidden = !any;
  }

  function renderPixDireto() {
    if (!PIX.chave) return;
    $('pd-tipo').textContent = PIX.tipo ? 'Chave ' + PIX.tipo : 'Chave Pix';
    $('pd-chave').textContent = PIX.chave;
    $('pd-quem').textContent = PIX.recebedor ? 'Recebedor: ' + PIX.recebedor : '';
    $('pixdireto').hidden = false;
    $('bar-copy').hidden = false;
    var done = function (btn, label) {
      var s = btn.querySelector('span');
      var old = s.textContent;
      s.textContent = 'Chave copiada!';
      setTimeout(function () { s.textContent = old; }, 2200);
    };
    $('pd-copy').addEventListener('click', function () { var b = this; copyText(PIX.chave, function () { done(b); }); });
    $('bar-copy').addEventListener('click', function () {
      var b = this;
      copyText(PIX.chave, function () {
        var s = b.querySelector('span'); var old = s.textContent;
        s.textContent = 'Copiado!'; b.querySelector('span').style.display = 'inline';
        setTimeout(function () { s.textContent = old; b.querySelector('span').style.display = ''; }, 2000);
      });
    });
  }

  // outras campanhas
  var campList = [];
  function renderCampaigns() {
    var seen = {};
    campList = (SITE.campanhas || []).filter(function (c) { return c && c.titulo; }).map(function (c, i) {
      var id = String(c.id || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20) || ('c' + (i + 1));
      return { id: id, titulo: c.titulo, foto: c.foto, descricao: c.descricao, categoria: c.categoria, historia: c.historia, meta: Number(c.meta) || 0, base: Number(c.arrecadado) || 0 };
    }).filter(function (c) { if (seen[c.id]) return false; seen[c.id] = 1; return true; });
    var box = $('camps');
    box.innerHTML = '';
    campList.forEach(function (c) {
      var ci = h('div', { class: 'ci' });
      if (safeUrl(c.foto)) ci.appendChild(h('img', { src: safeUrl(c.foto), alt: c.titulo, loading: 'lazy' })); else ci.appendChild(icon('i-paw', 36));
      var cb = h('div', { class: 'cb' }, [h('h3', { text: c.titulo }), c.categoria ? h('p', { class: 'cat', text: c.categoria }) : (c.descricao ? h('p', { class: 'cat', text: c.descricao }) : null)]);
      if (c.meta > 0) {
        cb.appendChild(h('div', { class: 'cbar', 'data-camp-bar': c.id }, [h('i')]));
        cb.appendChild(h('div', { class: 'cv', 'data-camp-val': c.id }));
      }
      var btn = h('button', { type: 'button', class: 'btn btn-amber', 'data-camp': c.id, text: 'Doar para esta campanha' });
      cb.appendChild(btn);
      var art = h('article', { class: 'camp', tabindex: '0', role: 'button', 'aria-label': 'Ver campanha: ' + c.titulo, 'data-camp-open': c.id }, [ci, cb]);
      box.appendChild(art);
    });
    $('campanhas').hidden = !campList.length;
    updateCampaigns({});
  }
  var lastSums = {};
  function updateCampaigns(sums) {
    lastSums = sums || {};
    campList.forEach(function (c) {
      if (!(c.meta > 0)) return;
      var raised = c.base + (sums[c.id] || 0);
      var pct = Math.max(0, Math.min(100, Math.round(raised / c.meta * 100)));
      var bar = document.querySelector('[data-camp-bar="' + c.id + '"] i'); if (bar) bar.style.width = pct + '%';
      var val = document.querySelector('[data-camp-val="' + c.id + '"]');
      if (val) { val.textContent = ''; val.appendChild(h('b', { text: brl2(raised) })); val.appendChild(h('span', { text: 'arrecadados' })); val.appendChild(h('small', { text: 'Meta de ' + brl2(c.meta) + ' · ' + pct + '%' })); }
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-camp]');
    if (!b) return;
    var c = campList.filter(function (x) { return x.id === b.getAttribute('data-camp'); })[0];
    if (!c) return;
    setCampaign(c);
    openSheet('unica', 'valor');
  });
  var cdFocus = null, cdCamp = null;
  function openCampPage(c) {
    cdCamp = c; cdFocus = document.activeElement;
    var im = $('cd-img'); im.innerHTML = '';
    if (safeUrl(c.foto)) im.appendChild(h('img', { src: safeUrl(c.foto), alt: c.titulo })); else im.appendChild(icon('i-paw', 64));
    $('cd-cat').textContent = c.categoria || '';
    $('cd-cat').hidden = !c.categoria;
    $('cd-title').textContent = c.titulo;
    var g = $('cd-goal'); g.hidden = !(c.meta > 0);
    if (c.meta > 0) {
      var raised = c.base + (lastSums[c.id] || 0), pct = Math.max(0, Math.min(100, Math.round(raised / c.meta * 100)));
      $('cd-raised').textContent = brl2(raised);
      $('cd-meta').textContent = 'arrecadados de uma meta de ' + brl2(c.meta) + ' · ' + pct + '%';
      $('cd-bar').style.width = pct + '%';
    }
    var tx = $('cd-text'); tx.innerHTML = '';
    String(c.historia || c.descricao || '').split(/\n+/).filter(Boolean).forEach(function (p) { tx.appendChild(h('p', { text: p })); });
    $('campdet').hidden = false;
    $('campdet').querySelector('.modal-box').scrollTop = 0;
    $('cd-go').focus();
  }
  function closeCampPage() {
    $('campdet').hidden = true;
    if (cdFocus && cdFocus.focus) { try { cdFocus.focus(); } catch (e) {} }
  }
  $('cd-x').addEventListener('click', closeCampPage);
  $('campdet').addEventListener('click', function (e) { if (e.target === this) closeCampPage(); });
  $('cd-go').addEventListener('click', function () {
    var c = cdCamp; $('campdet').hidden = true;
    if (c) { setCampaign(c); openSheet('unica', 'valor'); }
  });
  document.addEventListener('click', function (e) {
    var card = e.target.closest && e.target.closest('[data-camp-open]');
    if (!card) return;
    var c = campList.filter(function (x) { return x.id === card.getAttribute('data-camp-open'); })[0];
    if (c) openCampPage(c);
  });
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-camp-open]')) { e.preventDefault(); e.target.click(); }
  });
  function setCampaign(c) {
    state.campaign = c;
    $('campbox').hidden = !c;
    if (c) {
      $('campname').textContent = c.titulo;
      var im = $('campimg'); im.innerHTML = '';
      if (safeUrl(c.foto)) im.appendChild(h('img', { src: safeUrl(c.foto), alt: '' })); else im.appendChild(icon('i-paw', 20));
    }
  }
  $('campx').addEventListener('click', function () { setCampaign(null); });

  // galeria de fotos com ampliação
  var galItems = [], galIdx = 0, lbFocus = null;
  function renderGallery() {
    galItems = (SITE.fotos || []).filter(function (f) { return f && safeUrl(f.src); });
    if (!galItems.length) return;
    var g = $('gal');
    galItems.forEach(function (f, i) {
      var b = h('button', { type: 'button', 'aria-label': 'Ampliar foto' + (f.legenda ? ': ' + f.legenda : '') }, [
        h('img', { src: safeUrl(f.src), alt: f.legenda || 'Animal que precisa de ajuda', loading: 'lazy' }),
        f.legenda ? h('span', { text: f.legenda }) : null]);
      b.addEventListener('click', function () { openLightbox(i); });
      g.appendChild(b);
    });
    $('fotos').hidden = false;
  }
  function showPhoto(i) {
    galIdx = (i + galItems.length) % galItems.length;
    var f = galItems[galIdx];
    $('lb-img').src = safeUrl(f.src); $('lb-img').alt = f.legenda || '';
    $('lb-cap').textContent = f.legenda || '';
  }
  function openLightbox(i) {
    lbFocus = document.activeElement;
    showPhoto(i);
    $('lightbox').hidden = false;
    $('lb-x').focus();
  }
  function closeLightbox() {
    $('lightbox').hidden = true;
    if (lbFocus && lbFocus.focus) { try { lbFocus.focus(); } catch (e) {} }
  }
  $('lb-x').addEventListener('click', closeLightbox);
  $('lb-prev').addEventListener('click', function () { showPhoto(galIdx - 1); });
  $('lb-next').addEventListener('click', function () { showPhoto(galIdx + 1); });
  $('lightbox').addEventListener('click', function (e) { if (e.target === this) closeLightbox(); });

  function renderCarousel(secId, trackId, items, build) {
    items = (items || []).filter(Boolean);
    if (!items.length) return;
    var tr = $(trackId);
    items.forEach(function (it) { var n = build(it); if (n) tr.appendChild(n); });
    $(secId).hidden = !tr.children.length;
  }

  function renderCustos() {
    var items = (SITE.custos || []).filter(function (c) { return c && c.item && Number(c.valor) > 0; });
    if (!items.length) return;
    var tab = $('custos-tab'), total = 0;
    items.forEach(function (c) {
      total += Number(c.valor);
      tab.appendChild(h('div', { class: 'row' }, [h('span', { text: c.item }), h('b', { text: brl(Number(c.valor)) })]));
    });
    tab.appendChild(h('div', { class: 'row total' }, [h('span', { text: 'Total necessário por mês' }), h('b', { text: brl(total) })]));
    $('custos').hidden = false;
  }

  function renderTimeline() {
    var items = (SITE.atualizacoes || []).filter(function (a) { return a && a.titulo; });
    if (!items.length) return;
    var tl = $('tl');
    items.forEach(function (a) {
      tl.appendChild(h('li', {}, [a.quando ? h('div', { class: 'when', text: a.quando }) : null, h('h3', { text: a.titulo }), a.texto ? h('p', { text: a.texto }) : null]));
    });
    $('atualizacoes').hidden = false;
  }

  function renderFooter() {
    // redes sociais (só as que você preencher)
    var soc = $('ft-social');
    var wa = digits(ORG.whatsapp);
    [[ORG.instagram, 'Instagram', 'i-heart'], [ORG.facebook, 'Facebook', 'i-heart'], [wa ? 'https://wa.me/' + (wa.length <= 11 ? '55' + wa : wa) : '', 'WhatsApp', 'i-chat']].forEach(function (s) {
      var u = safeUrl(s[0]);
      if (u) soc.appendChild(h('a', { href: u, target: '_blank', rel: 'noopener', 'aria-label': s[1] }, [s[2] ? icon(s[2], 16) : h('b', { text: s[1] === 'Instagram' ? 'IG' : 'f', style: 'font-size:12px' })]));
    });
    soc.hidden = !soc.children.length;

    var info = $('ft-info');
    var line = function (ic, t) { info.appendChild(h('li', {}, [icon(ic, 14), h('span', { text: t })])); };
    var nm = [ORG.razaoSocial, ORG.cnpj ? 'CNPJ ' + ORG.cnpj : ''].filter(Boolean).join(' · ');
    if (nm) line('i-doc', nm);
    if (ORG.email) line('i-mail', ORG.email);
    if (ORG.endereco) line('i-pin', ORG.endereco);
    info.hidden = !info.children.length;

    // colunas de links (só com links que existem de verdade)
    var cols = $('ft-cols');
    function col(title, items) {
      if (!items.length) return;
      var ul = h('ul');
      items.forEach(function (it) { ul.appendChild(h('li', {}, [it])); });
      cols.appendChild(h('div', {}, [h('h3', { text: title }), ul]));
    }
    var openBtn = function (t, tab) { var b = h('button', { type: 'button', 'data-open': tab, text: t }); return b; };
    var anchor = function (t, id) { return h('a', { href: '#' + id, text: t }); };
    var ajuda = [openBtn('Doar agora', 'unica'), openBtn('Doar todo mês', 'mensal')];
    if (PIX.chave) ajuda.push(anchor('Doar via Pix', 'pixdireto'));
    col('Ajuda', ajuda);

    var abr = (SITE.abrigos || []).filter(function (x) { return x && x.nome; }).slice(0, 5).map(function (x) { return anchor(x.nome, 'abrigos'); });
    col('Abrigos', abr);

    var camp = [];
    if (!$('transparencia').hidden) camp.push(anchor('Transparência', 'transparencia'));
    if (!$('atualizacoes').hidden) camp.push(anchor('Atualizações', 'atualizacoes'));
    if (wa) camp.push(h('a', { href: 'https://wa.me/' + (wa.length <= 11 ? '55' + wa : wa), target: '_blank', rel: 'noopener', text: 'Contato' }));
    else if (ORG.email) camp.push(h('a', { href: 'mailto:' + ORG.email, text: 'Contato' }));
    col('Campanha', camp);

    col('Legal', (SITE.legal || []).filter(function (x) { return x && x.texto && safeUrl(x.url); })
      .map(function (x) { return h('a', { href: safeUrl(x.url), target: '_blank', rel: 'noopener', text: x.texto }); }));
    cols.hidden = !cols.children.length;
  }

  function renderFaq() {
    var list = $('faq-list');
    list.innerHTML = '';
    var contact = ORG.whatsapp ? 'pelo WhatsApp ' + ORG.whatsapp : (ORG.email ? 'pelo e-mail ' + ORG.email : '');
    var qa = [
      ['A doação é segura?', 'O Pix é gerado na hora e o pagamento acontece pelo app do seu banco. Confira sempre o valor e o nome do recebedor na tela do banco antes de confirmar. Nós nunca pedimos senha nem dados de cartão.'],
      ['Existe valor mínimo?', 'Cada doação pode ser de ' + brl0(cfg.min) + ' a ' + brl0(cfg.max) + '. Você escolhe um dos valores sugeridos ou digita outro dentro dessa faixa.'],
      ['Como funciona a doação mensal?', 'Você paga a 1ª doação por Pix e autoriza as próximas no app do seu banco (Pix Automático). A partir daí, o valor escolhido é cobrado todo mês. A disponibilidade depende do seu banco oferecer o Pix Automático.'],
      ['Como cancelo a doação mensal?', 'Você pode cancelar a autorização no próprio app do seu banco, na área de Pix Automático ou autorizações do Pix' + (contact ? ', ou pedir o cancelamento à ONG ' + contact + '.' : '.')],
      ['Vou receber um comprovante?', 'O comprovante do Pix fica disponível no app do seu banco, na hora do pagamento.'],
      ['Para onde vai o dinheiro?', 'As doações ajudam a ONG a cuidar de animais desabrigados e doentes: tratamento veterinário, remédios, ração e abrigo.']
    ];
    qa.forEach(function (q) { list.appendChild(h('details', {}, [h('summary', { text: q[0] }), h('p', { text: q[1] })])); });
  }

  // carrossel: setas rolam um cartão
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-car]');
    if (!b) return;
    var tr = $(b.getAttribute('data-car'));
    var dir = Number(b.getAttribute('data-dir'));
    var card = tr.firstElementChild;
    var step = card ? card.getBoundingClientRect().width + 16 : 280;
    tr.scrollBy({ left: dir * step, behavior: 'smooth' });
  });

  /* =========================================================
     Meta, notificações reais, barra fixa
     ========================================================= */
  function renderGoal(d) {
    if (!d || !(d.goal > 0)) return;
    var pct = Math.max(0, Math.min(100, Math.round((d.raised / d.goal) * 100)));
    $('goal-raised').textContent = brl0(d.raised);
    $('goal-total').textContent = brl0(d.goal);
    $('goal-pct').textContent = pct + '%';
    $('goal-bar').setAttribute('aria-valuenow', String(pct));
    $('goalcard').hidden = false;
    $('goalcard').querySelector('.goal').hidden = false;
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () { $('goal-fill').style.width = pct + '%'; });
    });
  }

  var toastTimer = null;
  function ago(iso) {
    var min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
    if (min < 2) return 'agora há pouco';
    if (min < 60) return 'há ' + min + ' min';
    var hh = Math.round(min / 60);
    return 'há ' + hh + (hh === 1 ? ' hora' : ' horas');
  }
  function toastText(item) {
    if (item.kind === 'mensal-nova') return 'Uma pessoa passou a ajudar todo mês com ' + brl0(item.amount);
    if (item.kind === 'mensal') return 'Doação mensal de ' + brl0(item.amount) + ' recebida';
    return 'Uma pessoa doou ' + brl0(item.amount);
  }
  function showToast(item) {
    if (!$('downsell').hidden || !$('sheet').hidden) return; // não aparece por cima das janelas
    $('toast-t').textContent = toastText(item);
    $('toast-s').textContent = ago(item.at);
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { $('toast').hidden = true; }, 5500);
  }
  function startToasts(recent) {
    if (!recent || !recent.length) return; // sem doações reais recentes: não mostra nada
    var queue = recent.slice(0, 5), i = 0;
    setTimeout(function next() {
      if (i >= queue.length) return;
      showToast(queue[i++]);
      setTimeout(next, 11000);
    }, 6000);
  }

  function loadMeta(withToasts) {
    fetch('/api/meta')
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d.min > 0) cfg.min = d.min;
        if (d.max > 0) cfg.max = d.max;
        cfg.mensalExigeCpf = d.mensalExigeCpf !== false;
        $('from-mensal').textContent = 'A partir de ' + brl0(cfg.min) + '/mês';
        $('bar-from').textContent = 'A partir de ' + brl0(cfg.min) + '/mês';
        $('range').textContent = '(de ' + brl0(cfg.min) + ' a ' + brl0(cfg.max) + ')';
        renderFaq();
        pickDefaultAmount();
        renderAmounts();
        renderGoal(d);
        updateCampaigns(d.campanhas || {});
        if (withToasts) startToasts(d.recent);
      })
      .catch(function () { /* sem meta: a barra simplesmente não aparece */ });
  }

  // barra fixa: aparece depois de passar do topo, e some com a janela aberta
  var bar = $('bar');
  function updateBar() {
    var on = window.scrollY > 420 && $('sheet').hidden;
    bar.classList.toggle('on', on);
    document.body.classList.toggle('has-bar', on);
  }
  window.addEventListener('scroll', updateBar, { passive: true });

  /* =========================================================
     Janela de doação
     ========================================================= */
  var sheet = $('sheet');
  var steps = { valor: $('s-valor'), dados: $('s-dados'), pix: $('s-pix'), ok: $('s-ok') };
  var state = { campaign: null, tab: 'mensal', amount: 50, custom: '', step: 'valor', loading: false, chargeId: null, kind: null, timer: null, startedAt: 0, paidAmount: 0 };
  var engaged = false;

  function show(step) {
    state.step = step;
    Object.keys(steps).forEach(function (k) { steps[k].hidden = k !== step; });
    sheet.querySelector('.modal-box').scrollTop = 0;
  }

  function pickDefaultAmount() {
    var list = amountList();
    if (list.indexOf(state.amount) < 0) state.amount = list.indexOf(50) >= 0 ? 50 : list[0];
  }
  function amountList() {
    var l = ALL_AMOUNTS.filter(function (n) { return n >= cfg.min && n <= cfg.max; });
    return l.length ? l : [cfg.min];
  }
  function effective() {
    var raw = state.custom.replace(/\./g, '').replace(',', '.').trim();
    var v = parseFloat(raw);
    if (raw && !isNaN(v)) return v;
    return state.amount;
  }
  function renderAmounts() {
    var box = $('amounts');
    var hasCustom = state.custom.trim() !== '';
    box.innerHTML = '';
    amountList().forEach(function (n) {
      var b = h('button', { type: 'button', class: 'amt', text: 'R$ ' + n });
      b.setAttribute('aria-pressed', String(!hasCustom && state.amount === n));
      b.addEventListener('click', function () {
        state.amount = n; state.custom = ''; $('outro').value = '';
        markEngaged(); renderAmounts(); $('err1').hidden = true;
      });
      box.appendChild(b);
    });
  }
  function setTab(t) {
    state.tab = t;
    $('tab-mensal').setAttribute('aria-selected', String(t === 'mensal'));
    $('tab-unica').setAttribute('aria-selected', String(t === 'unica'));
    $('note-mensal').hidden = t !== 'mensal';
    $('go').textContent = 'Continuar';
  }

  var lastFocus = null;
  function openSheet(tab, step) {
    if (tab) { setTab(tab); if (!step) step = 'valor'; } // botão novo = sempre começa pela escolha do tipo e valor
    lastFocus = document.activeElement;
    if (state.step === 'pix' && state.chargeId) { /* volta para o Pix já gerado */ }
    else if (state.step === 'ok') show('valor');
    else show(step || state.step || 'valor');
    renderAmounts();
    $('err1').hidden = true; $('err2').hidden = true;
    sheet.hidden = false;
    updateBar();
    $('toast').hidden = true;
    var first = state.step === 'valor' ? $('sh-x') : (state.step === 'dados' ? $('nome') : $('sh-x'));
    setTimeout(function () { first.focus(); }, 30);
  }
  function closeSheet() {
    sheet.hidden = true;
    updateBar();
    if (state.step === 'pix' || state.step === 'ok') resetFlow(); // fechar na tela do Pix encerra a consulta
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
  }
  function userClosesSheet() {
    var wasForm = state.step === 'valor' || state.step === 'dados';
    closeSheet();
    // escolheu um valor e desistiu: mostra o downsell (uma vez por visita)
    if (wasForm && canShowDownsell(true)) openDownsell();
  }
  function resetFlow() {
    stopPolling();
    state.chargeId = null; state.kind = null;
    show('valor');
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-open]');
    if (!b) return;
    e.preventDefault();
    setCampaign(null);
    openSheet(b.getAttribute('data-open'));
  });
  $('sh-x').addEventListener('click', userClosesSheet);
  sheet.addEventListener('click', function (e) { if (e.target === sheet) userClosesSheet(); });
  $('again').addEventListener('click', closeSheet);
  document.querySelectorAll('[data-tab]').forEach(function (t) {
    t.addEventListener('click', function () { setTab(t.getAttribute('data-tab')); markEngaged(); });
  });

  /* ----- máscaras ----- */
  function fmtDoc(v) {
    var d = digits(v).slice(0, 14);
    if (d.length <= 11) return d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
    return d.replace(/(\d{2})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1/$2').replace(/(\d{4})(\d{1,2})$/, '$1-$2');
  }
  function fmtPhone(v) {
    var d = digits(v).slice(0, 11);
    if (d.length <= 2) return d;
    if (d.length <= 6) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
    if (d.length <= 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
    return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
  }
  $('cpf').addEventListener('input', function () { this.value = fmtDoc(this.value); markEngaged(); });
  $('celular').addEventListener('input', function () { this.value = fmtPhone(this.value); markEngaged(); });
  $('outro').addEventListener('input', function () { state.custom = this.value; markEngaged(); renderAmounts(); $('err1').hidden = true; });
  ['nome', 'email'].forEach(function (id) { $(id).addEventListener('input', markEngaged); });

  /* ----- QR Code (gerado aqui, a partir do copia e cola) ----- */
  function makeQr(text) {
    try {
      var qr = window.qrcode(0, 'M');
      qr.addData(text); qr.make();
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(qr.createSvgTag(4, 4));
    } catch (e) { return null; }
  }

  /* ----- etapa 1 -> 2 ----- */
  function err(id, msg) { var p = $(id); p.hidden = false; p.textContent = msg; }

  $('s-valor').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = effective();
    if (isNaN(v) || v < cfg.min) return err('err1', 'O valor mínimo é ' + brl(cfg.min) + '.');
    if (v > cfg.max) return err('err1', 'O valor máximo é ' + brl(cfg.max) + '.');
    $('err1').hidden = true;
    var m = state.tab === 'mensal';
    var needCpf = m && cfg.mensalExigeCpf;
    $('cpf-o').textContent = needCpf ? '(obrigatório)' : '(opcional)';
    $('email-o').textContent = m ? '(obrigatório)' : '(opcional)';
    $('cel-o').textContent = m ? '(obrigatório)' : '(opcional)';
    $('dados-sub').textContent = needCpf ? 'Na doação mensal (Pix Automático) todos os campos são obrigatórios.' : 'Só o nome é obrigatório.';
    $('consent-l').hidden = !m;
    $('anon-l').hidden = m;
    $('anon').checked = false; $('extra').hidden = false;
    $('pay').textContent = m ? 'Gerar Pix da 1ª doação de ' + brl(v) : 'Gerar Pix de ' + brl(v);
    show('dados');
    $('nome').focus();
  });
  $('anon').addEventListener('change', function () {
    $('extra').hidden = this.checked;
    $('err2').hidden = true;
  });
  $('back1').addEventListener('click', function () { show('valor'); });
  $('back2').addEventListener('click', resetFlow);

  /* ----- etapa 2 -> 3: criar Pix ----- */
  $('s-dados').addEventListener('submit', function (e) {
    e.preventDefault();
    if (state.loading) return;
    if (DEMO) return err('err2', 'Modo exemplo: o Pix está desligado.');
    var m = state.tab === 'mensal';
    var amount = effective();
    var name = $('nome').value.trim(), email = $('email').value.trim();
    var doc = digits($('cpf').value), phone = digits($('celular').value);

    var anon = !m && $('anon').checked;
    if (name.length < 2) { $('nome').focus(); return err('err2', 'Informe seu nome.'); }
    if (email && !/^\S+@\S+\.\S+$/.test(email)) { $('email').focus(); return err('err2', 'Confira o e-mail digitado.'); }
    if (doc && doc.length !== 11 && doc.length !== 14) { $('cpf').focus(); return err('err2', 'Confira o CPF ou CNPJ digitado.'); }
    if (m && cfg.mensalExigeCpf && !doc) { $('cpf').focus(); return err('err2', 'Informe o CPF ou CNPJ para a doação mensal.'); }
    if (phone && phone.length !== 10 && phone.length !== 11) { $('celular').focus(); return err('err2', 'Confira o celular (com DDD).'); }
    if (m && !email) { $('email').focus(); return err('err2', 'Informe o e-mail para a doação mensal.'); }
    if (m && !phone) { $('celular').focus(); return err('err2', 'Informe o celular com DDD para a doação mensal.'); }
    if (m && !$('consent').checked) return err('err2', 'Marque a caixa para autorizar a doação mensal.');

    $('err2').hidden = true;
    state.loading = true;
    clearTimeout(idleTimer);
    $('pay').disabled = true;
    var oldLabel = $('pay').textContent;
    $('pay').textContent = 'Gerando Pix…';

    fetch(m ? '/api/mensal' : '/api/pix/charges', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ campaign: state.campaign ? state.campaign.id : '', amount: amount, donor: { name: name, anonymous: anon, email: anon ? '' : email, document: anon ? '' : doc, phone: anon ? '' : phone } })
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok || !res.d || !res.d.brCode) throw new Error(((res.d && res.d.error) || 'Não foi possível gerar o Pix agora. Tente novamente.') + (res.d && res.d.detail ? ' [' + res.d.detail + ']' : ''));
        state.chargeId = res.d.id;
        state.kind = m ? 'mensal' : 'unica';
        state.paidAmount = amount;

        $('pb-tag').textContent = m ? 'Doação mensal em andamento' : 'Doação em andamento';
        $('pb-sub').textContent = m
          ? 'Pague a 1ª doação de ' + brl(amount) + ' e autorize as próximas no app do seu banco.'
          : 'Sua doação de ' + brl(amount) + ' será confirmada após o pagamento do Pix.';
        $('how3').textContent = m
          ? 'Confira os ' + brl(amount) + ', pague e autorize a cobrança mensal'
          : 'Confira os ' + brl(amount) + ' e finalize a doação';
        $('brcode').value = res.d.brCode;
        $('copy-t').textContent = 'Copiar código Pix';

        var img = makeQr(res.d.brCode);
        if (!img) { var api = String(res.d.qrCodeBase64 || ''); if (api.indexOf('data:image/') === 0) img = api; }
        if (img) { $('qr').src = img; $('qrcard').hidden = false; } else { $('qr').removeAttribute('src'); $('qrcard').hidden = true; }

        $('wait-t').textContent = 'Aguardando a confirmação do pagamento…';
        show('pix');
        startPolling();
      })
      .catch(function (er) { err('err2', er.message || 'Não foi possível gerar o Pix agora. Tente novamente.'); })
      .then(function () { state.loading = false; $('pay').disabled = false; $('pay').textContent = oldLabel; });
  });

  $('copy').addEventListener('click', function () {
    copyText($('brcode').value, function () { $('copy-t').textContent = 'Código copiado!'; });
  });

  /* ----- consulta do pagamento ----- */
  function stopPolling() { if (state.timer) { clearInterval(state.timer); state.timer = null; } }

  function startPolling() {
    stopPolling();
    state.startedAt = Date.now();
    var monthly = state.kind === 'mensal';
    var url = (monthly ? '/api/mensal/' : '/api/pix/charges/') + encodeURIComponent(state.chargeId);
    state.timer = setInterval(function () {
      if (Date.now() - state.startedAt > POLL_MAX_MS) {
        stopPolling();
        $('wait-t').textContent = 'O tempo para pagar acabou. Clique em "Alterar valor" para gerar um novo Pix.';
        return;
      }
      fetch(url)
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (d && (d.status === 'paid' || d.status === 'active')) { stopPolling(); finished(monthly); }
          else if (d && d.status === 'failed') { stopPolling(); $('wait-t').textContent = 'O pagamento não foi concluído. Clique em "Alterar valor" para tentar de novo.'; }
        })
        .catch(function () { /* falha de rede momentânea: tenta de novo no próximo ciclo */ });
    }, POLL_MS);
  }

  function finished(monthly) {
    var v = brl(state.paidAmount);
    if (monthly) {
      $('ok-title').textContent = 'Sua doação mensal está ativa!';
      $('ok-text').textContent = 'Recebemos a 1ª doação de ' + v + '. Se você autorizou o Pix Automático no seu banco, as próximas serão cobradas todo mês. Você pode cancelar quando quiser, pelo app do banco. Muito obrigado por ajudar os animais!';
    } else {
      $('ok-title').textContent = 'Obrigado por fazer parte!';
      $('ok-text').textContent = 'Recebemos sua doação de ' + v + '. Muito obrigado por ajudar os animais! O comprovante do Pix está no app do seu banco.';
    }
    show('ok');
    loadMeta(false); // a doação já entra na barra de meta
  }

  /* =========================================================
     Downsell (saiu depois de escolher um valor)
     ========================================================= */
  var ds = $('downsell');
  var idleTimer = null;
  var pageStart = Date.now();
  var dsFocus = null;

  function sheetOnForm() { return !sheet.hidden && (state.step === 'valor' || state.step === 'dados'); }
  function canShowDownsell(fromClose) {
    return engaged && !sget('ds-shown') && ds.hidden && Date.now() - pageStart > MIN_TIME_ON_PAGE_MS &&
      (fromClose || sheetOnForm());
  }
  function armIdle() {
    clearTimeout(idleTimer);
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
      idleTimer = setTimeout(function () { if (canShowDownsell(false)) openDownsell(); }, IDLE_MOBILE_MS);
    }
  }
  function markEngaged() { engaged = true; armIdle(); }

  function animalsNumber() {
    var n = (SITE.numeros || []).filter(function (x) { return x && x.tratamento; })[0];
    var v = n ? parseInt(digits(n.valor), 10) : NaN;
    return isNaN(v) ? null : v;
  }

  function openDownsell() {
    sset('ds-shown', '1');
    var eff = effective();
    var animals = animalsNumber();
    $('ds-text').textContent = 'Antes de sair, saiba que ' + (animals ? animals + ' animais em tratamento' : 'muitos animais') + ' ainda precisam da sua ajuda. Cada doação faz a diferença.';
    $('ds-main-t').textContent = (eff >= cfg.min && eff <= cfg.max) ? 'Continuar minha doação de ' + brl0(eff) : 'Continuar minha doação';
    $('ds-alt').textContent = 'Doar só ' + brl0(cfg.min) + ' agora';
    $('ds-alt').hidden = !(eff > cfg.min);
    dsFocus = document.activeElement;
    $('toast').hidden = true;
    ds.hidden = false;
    $('ds-main').focus();
  }
  function closeDownsell() {
    ds.hidden = true;
    if (dsFocus && dsFocus.focus) { try { dsFocus.focus(); } catch (e) {} }
  }

  $('ds-x').addEventListener('click', closeDownsell);
  $('ds-no').addEventListener('click', closeDownsell);
  ds.addEventListener('click', function (e) { if (e.target === ds) closeDownsell(); });

  $('ds-main').addEventListener('click', function () {
    ds.hidden = true;
    var step = state.step === 'dados' ? 'dados' : 'valor';
    openSheet(null, step);
    if (step === 'valor') $('s-valor').requestSubmit ? $('s-valor').requestSubmit() : $('go').click();
  });
  $('ds-alt').addEventListener('click', function () {
    state.amount = cfg.min; state.custom = ''; $('outro').value = '';
    ds.hidden = true;
    openSheet('unica', 'valor');
    $('s-valor').requestSubmit ? $('s-valor').requestSubmit() : $('go').click();
  });

  document.addEventListener('keydown', function (e) {
    if (!$('campdet').hidden && sheet.hidden && e.key === 'Escape') { closeCampPage(); return; }
    var lbx = $('lightbox');
    if (!lbx.hidden) {
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowLeft') showPhoto(galIdx - 1);
      else if (e.key === 'ArrowRight') showPhoto(galIdx + 1);
      else if (e.key === 'Tab') { // foco preso nos botões da foto
        var its = [$('lb-x'), $('lb-prev'), $('lb-next')], k = its.indexOf(document.activeElement);
        e.preventDefault(); its[(k + (e.shiftKey ? -1 : 1) + its.length) % its.length].focus();
      }
      return;
    }
    var topModal = !ds.hidden ? ds : (!sheet.hidden ? sheet : null);
    if (!topModal) return;
    if (e.key === 'Escape') { if (topModal === ds) closeDownsell(); else userClosesSheet(); return; }
    if (e.key === 'Tab') { // mantém o foco dentro da janela
      var items = Array.prototype.filter.call(
        topModal.querySelectorAll('button,input,a[href],summary'),
        function (n) { return !n.disabled && n.offsetParent !== null; });
      if (!items.length) return;
      var first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  // computador: mouse saindo pela parte de cima da janela = intenção de sair
  document.addEventListener('mouseout', function (e) {
    if (e.relatedTarget === null && e.clientY <= 0 && canShowDownsell(false)) openDownsell();
  });

  /* ---------------- animações ao rolar ---------------- */
  function initAnimations() {
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !('IntersectionObserver' in window)) return;
    document.documentElement.classList.add('js-anim');

    var fmt = function (n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
    var count = function (el) {
      var target = parseInt(digits(el.getAttribute('data-n')), 10);
      if (isNaN(target)) return;
      var t0 = null, dur = 1400;
      (function step(ts) {
        if (t0 === null) t0 = ts;
        var p = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        el.textContent = fmt(Math.round(target * e));
        if (p < 1) requestAnimationFrame(step); else el.textContent = fmt(target);
      })(performance.now());
    };
    document.querySelectorAll('.stat b').forEach(function (b) {
      var raw = b.textContent;
      if (/^[\d.]+$/.test(raw)) { b.setAttribute('data-n', raw); b.setAttribute('data-count', '1'); b.textContent = '0'; }
    });

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target;
        el.classList.add('in');
        if (el.getAttribute('data-count')) count(el);
        io.unobserve(el);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -30px 0px' });

    document.querySelectorAll('.sec-head,.step,.camp,.slide,.vs>div,.card,details,.table,.tl li,.mission .wrap,.gal button,.cta-center,.pixbox,.final h2').forEach(function (el, i) {
      el.classList.add('rv');
      el.style.transitionDelay = ((i % 4) * 70) + 'ms';
      io.observe(el);
    });
    document.querySelectorAll('.stat b[data-count]').forEach(function (b) { io.observe(b); });
  }

  /* ---------------- início ---------------- */
  renderStatic();
  initAnimations();
  setTab('mensal');
  renderAmounts();
  updateBar();
  loadMeta(true);
})();
