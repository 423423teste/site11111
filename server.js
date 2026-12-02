// Servidor da doação Pix — Patinhas de Esperança
// Conversa com a API da Flevopag. A chave secreta fica SÓ aqui (variável de ambiente),
// nunca na página.
//
// Rotas:
//   POST /api/pix/charges        cria um Pix único
//   GET  /api/pix/charges/:id    consulta o status do Pix único (pending | paid | failed)
//   POST /api/mensal             cria uma doação mensal (Pix recorrente / Pix Automático)
//   GET  /api/mensal/:id         status da doação mensal (pending | active)
//   POST /api/pix/webhook        aviso de pagamento enviado pela Flevopag
//   GET  /api/meta               meta de arrecadação e doações recentes (dados reais)
//
// Requer Node 20.6+.  Rodar:  npm install && npm start

const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.FLEVOPAY_API_KEY;
const BASE_URL = (process.env.FLEVOPAY_BASE_URL || '').replace(/\/$/, '');
const PUBLIC_URL = (process.env.PUBLIC_BASE_URL || '').replace(/\/$/, '');
// Senha secreta que vai na URL do webhook (a documentação não traz assinatura).
const WEBHOOK_TOKEN = process.env.WEBHOOK_TOKEN || '';

// Faixa de valores aceita (em reais), valendo para Pix único e doação mensal
const MIN_REAIS = Number(process.env.VALOR_MIN || 20);
const MAX_REAIS = Number(process.env.VALOR_MAX || 300);
const MIN_CENTS = Math.round(MIN_REAIS * 100);
const MAX_CENTS = Math.round(MAX_REAIS * 100);
const fmtReais = (n) => 'R$ ' + n.toFixed(2).replace('.', ',');

// Meta da barra de arrecadação (em reais). A página soma as doações REAIS confirmadas
// em cima do valor inicial.
const GOAL = Number(process.env.META_VALOR || 50000);
const RAISED_BASE = Number(process.env.ARRECADADO_INICIAL || 8000);

if (!API_KEY || !BASE_URL) {
  console.error('Faltam FLEVOPAY_API_KEY e/ou FLEVOPAY_BASE_URL no ambiente (.env).');
  process.exit(1);
}
if (!WEBHOOK_TOKEN) {
  console.warn('AVISO: WEBHOOK_TOKEN não definido. Doações MENSAIS só são confirmadas pelo aviso da Flevopag, ' +
    'que precisa dessa senha. Veja o README.');
}

const app = express();
app.set('trust proxy', 1); // atrás do Nginx: pega o IP real do visitante
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; media-src 'self'; connect-src 'self'; frame-ancestors 'none'"
  );
  next();
});
app.use(express.json({ limit: '20kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ---------- utilidades ----------
const onlyDigits = (v) => String(v || '').replace(/\D/g, '');

function validCpf(cpf) {
  if (cpf.length !== 11 || /^(\d)\1+$/.test(cpf)) return false;
  for (const t of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < t; i++) sum += Number(cpf[i]) * (t + 1 - i);
    const d = ((sum * 10) % 11) % 10;
    if (d !== Number(cpf[t])) return false;
  }
  return true;
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// limite simples de tentativas por IP (evita abuso na criação de cobranças)
const hits = new Map();
function rateLimit(req, res, next) {
  const ip = req.ip;
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  if (list.length >= 15) return res.status(429).json({ error: 'Muitas tentativas. Tente de novo em alguns minutos.' });
  list.push(now);
  hits.set(ip, list);
  next();
}

async function flevo(pathAndQuery, options = {}) {
  const res = await fetch(BASE_URL + pathAndQuery, {
    ...options,
    headers: { 'Content-Type': 'application/json', 'X-API-Key': API_KEY, ...(options.headers || {}) },
  });
  let body = null;
  try { body = await res.json(); } catch (e) {}
  return { ok: res.ok, status: res.status, body };
}

// Texto de erro devolvido pela Flevopag (curto), para a página mostrar o motivo real.
function apiDetail(r) {
  const b = r && r.body;
  let m = '';
  if (b) {
    m = b.message || b.error || b.erro || (Array.isArray(b.errors) ? b.errors.map((e) => e.message || e).join('; ') : b.errors) || '';
    if (typeof m !== 'string') m = JSON.stringify(m);
  }
  return ('http ' + (r ? r.status : '?') + (m ? ': ' + m : '')).slice(0, 220);
}

function mapStatus(s) {
  const v = String(s || '').toLowerCase();
  if (v === 'approved') return 'paid';
  if (['failed', 'refunded', 'chargeback'].includes(v)) return 'failed';
  return 'pending'; // pending, processing, under_review
}

// Valida valor + dados do doador. Só o NOME é obrigatório; e-mail, CPF/CNPJ e celular são
// opcionais (mas, se vierem preenchidos, precisam estar corretos). Nunca inventamos dados:
// o que não foi informado simplesmente não é enviado para a Flevopag.
// Exceção: na doação mensal o CPF/CNPJ é exigido pela documentação do Pix recorrente
// (MENSAL_EXIGE_CPF=0 no .env desliga essa exigência, para você testar).
const MENSAL_EXIGE_CPF = process.env.MENSAL_EXIGE_CPF !== '0';
function readDonation(b, monthly) {
  const cents = Math.round(Number(b.amount) * 100);
  if (!Number.isFinite(cents) || cents < MIN_CENTS || cents > MAX_CENTS) {
    return { error: 'O valor deve ficar entre ' + fmtReais(MIN_REAIS) + ' e ' + fmtReais(MAX_REAIS) + '.' };
  }
  const anonymous = b.donor?.anonymous === true;
  const name = String(b.donor?.name || '').trim().slice(0, 120);
  const email = String(b.donor?.email || '').trim().slice(0, 120);
  const document = onlyDigits(b.donor?.document);
  const phone = onlyDigits(b.donor?.phone);
  if (name.length < 2) return { error: 'Informe seu nome.' };
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return { error: 'Confira o e-mail digitado.' };
  if (document && !(document.length === 14 || validCpf(document))) return { error: 'Confira o CPF ou CNPJ digitado.' };
  if (phone && (phone.length < 10 || phone.length > 11)) return { error: 'Confira o celular (com DDD).' };
  if (monthly && MENSAL_EXIGE_CPF && !document) return { error: 'Para a doação mensal (Pix Automático) informe o CPF ou CNPJ.' };
  if (monthly && !email) return { error: 'Para a doação mensal informe o e-mail.' };
  if (monthly && !phone) return { error: 'Para a doação mensal informe o celular com DDD.' };
  const campaign = /^[a-z0-9]{1,20}$/.test(String(b.campaign || '')) ? String(b.campaign) : '';
  return { cents, name, email, document, phone, anonymous, campaign };
}

// Dados PRÓPRIOS da ONG/sua conta, usados só no Pix ÚNICO quando o doador não preenche e-mail,
// CPF/CNPJ ou celular (a Flevopag costuma exigir). Você preenche no .env com dados reais seus.
// O servidor NÃO inventa CPF, e-mail ou telefone. Não vale para a doação mensal.
const PAD_EMAIL = (process.env.PAGADOR_PADRAO_EMAIL || '').trim();
const PAD_DOC = onlyDigits(process.env.PAGADOR_PADRAO_CPF);
const PAD_PHONE = onlyDigits(process.env.PAGADOR_PADRAO_TELEFONE);
if (PAD_DOC && !(PAD_DOC.length === 14 || validCpf(PAD_DOC))) {
  console.error('PAGADOR_PADRAO_CPF inválido no .env.'); process.exit(1);
}
function fillDefaults(d) {
  if (!d.email && PAD_EMAIL) d.email = PAD_EMAIL;
  if (!d.document && PAD_DOC) d.document = PAD_DOC;
  if (!d.phone && PAD_PHONE) d.phone = PAD_PHONE;
  return d;
}

// só inclui no "customer" o que foi informado
function customerOf(d, only) {
  const c = { name: d.name };
  if (d.email && !only) c.email = d.email;
  if (d.document) c.document = d.document;
  if (d.phone && !only) c.phone = d.phone;
  return c;
}

// ---------- registro das doações confirmadas ----------
// Só entra aqui o que a Flevopag confirmou como pago. Alimenta a meta e as notificações.
const LOG_FILE = path.join(__dirname, 'doacoes-confirmadas.jsonl');
const confirmed = new Map(); // chave -> { at, cents, kind, campanha }

(function loadLog() {
  try {
    fs.readFileSync(LOG_FILE, 'utf8').split('\n').filter(Boolean).forEach((line) => {
      try {
        const o = JSON.parse(line);
        if (o.reference) confirmed.set(o.reference, { at: o.at, cents: Number(o.amount) || 0, kind: o.kind || 'unica', campanha: o.campanha || '' });
      } catch (e) {}
    });
  } catch (e) {}
})();

function recordDonation(key, cents, kind, status, campanha) {
  if (confirmed.has(key)) return false; // já registrada (webhook + consulta da página)
  const rec = { at: new Date().toISOString(), reference: key, amount: cents, kind, status, campanha: campanha || '' };
  confirmed.set(key, { at: rec.at, cents, kind, campanha: rec.campanha });
  try {
    fs.appendFileSync(LOG_FILE, JSON.stringify(rec) + '\n');
  } catch (e) {
    console.error('Não consegui gravar a doação confirmada:', e.message);
  }
  // AQUI: enviar e-mail de recibo/agradecimento, avisar a ONG, etc.
  return true;
}

// o valor (em centavos) vai dentro da referência: DOACAO-<centavos>-<hora>-<aleatório>
const centsFromRef = (ref) => {
  const m = /^DOACAO-(\d{3,6})-/.exec(ref);
  return m ? Number(m[1]) : 0;
};
// a campanha (opcional) vai no fim da referência: DOACAO-<centavos>-<hora>-<aleatório>-<campanha>
const campaignFromRef = (ref) => {
  const p = ref.split('-');
  return p.length === 5 && /^[a-z0-9]{1,20}$/.test(p[4]) ? p[4] : '';
};
function registerSingle(ref, tx) {
  const cents = centsFromRef(ref) || Number(tx && tx.amount) || 0;
  recordDonation(ref, cents, 'unica', tx && tx.status, campaignFromRef(ref));
}

// ---------- doações mensais ----------
// Guardamos só o necessário para identificar o doador num pedido de cancelamento.
// O CPF/CNPJ NÃO é guardado: vai direto para a Flevopag.
const SUBS_FILE = path.join(__dirname, 'assinaturas.json');
let subs = new Map(); // subscription_id -> { cents, name, email, phone, at, active, activeAt }
try {
  subs = new Map(Object.entries(JSON.parse(fs.readFileSync(SUBS_FILE, 'utf8'))));
} catch (e) {}
function saveSubs() {
  try {
    fs.writeFileSync(SUBS_FILE, JSON.stringify(Object.fromEntries(subs), null, 2));
  } catch (e) {
    console.error('Não consegui gravar assinaturas.json:', e.message);
  }
}

// ---------- 1) Pix único: criar ----------
app.post('/api/pix/charges', rateLimit, async (req, res) => {
  const d = readDonation(req.body || {}, false);
  if (d.error) return res.status(400).json({ error: d.error });
  fillDefaults(d);

  const reference = 'DOACAO-' + d.cents + '-' + Date.now() + '-' + crypto.randomBytes(3).toString('hex') + (d.campaign ? '-' + d.campaign : '');
  const payload = {
    amount: d.cents,
    description: 'Doação - Patinhas de Esperança',
    reference,
    source: 'api_externa', // dispensa o productHash
    customer: customerOf(d, false),
  };
  if (PUBLIC_URL) {
    payload.postback_url = PUBLIC_URL + '/api/pix/webhook' + (WEBHOOK_TOKEN ? '?token=' + encodeURIComponent(WEBHOOK_TOKEN) : '');
  }

  try {
    const r = await flevo('/transaction', { method: 'POST', body: JSON.stringify(payload) });
    if (!r.ok || !r.body || !r.body.qr_code) {
      console.error('Falha ao criar cobrança:', r.status, JSON.stringify(r.body));
      return res.status(502).json({ error: 'Não foi possível gerar o Pix agora.', detail: apiDetail(r) });
    }
    res.json({
      id: reference,
      brCode: r.body.qr_code, // Pix copia e cola
      qrCodeBase64: r.body.qr_code_base64, // imagem do QR Code (data:image/png;base64,...)
      expiresAt: r.body.expires_at,
      amount: d.cents / 100,
    });
  } catch (err) {
    console.error('Erro ao falar com a Flevopag:', err.message);
    res.status(502).json({ error: 'Não foi possível gerar o Pix agora.', detail: 'sem conexão com a Flevopag (' + err.message + ')' });
  }
});

// ---------- 2) Pix único: status ----------
app.get('/api/pix/charges/:id', async (req, res) => {
  const ref = String(req.params.id || '');
  if (!/^DOACAO-[\w-]{5,60}$/.test(ref)) return res.status(400).json({ error: 'id inválido' });
  try {
    const r = await flevo('/query?action=list_transactions&external_id=' + encodeURIComponent(ref));
    const list = Array.isArray(r.body) ? r.body : r.body?.data || r.body?.transactions || [];
    const tx = list[0];
    const status = tx ? mapStatus(tx.status) : 'pending';
    if (status === 'paid') registerSingle(ref, tx);
    res.json({ status });
  } catch (err) {
    res.status(502).json({ error: 'Não foi possível consultar agora.' });
  }
});

// ---------- 3) doação mensal: criar ----------
// A Flevopag devolve um QR Code que cobra a 1ª parcela na hora e pede ao doador para
// autorizar as próximas no app do banco (Pix Automático, "Jornada 3" na documentação).
app.post('/api/mensal', rateLimit, async (req, res) => {
  const d = readDonation(req.body || {}, true);
  if (d.error) return res.status(400).json({ error: d.error });

  const reference = 'MENSAL-' + d.cents + '-' + Date.now() + '-' + crypto.randomBytes(3).toString('hex');
  const payload = {
    amount: d.cents,
    periodicity: 'MENSAL',
    plan_name: 'Doação mensal - Patinhas de Esperança',
    reference_id: reference,
    customer: customerOf(d, false), // nome, e-mail, CPF/CNPJ e celular
  };

  try {
    const r = await flevo('/pix_recurring.php', { method: 'POST', body: JSON.stringify(payload) });
    const b = r.body || {};
    if (!r.ok || !b.success || !b.subscription_id || !b.qr_code) {
      console.error('Falha ao criar assinatura:', r.status, JSON.stringify(b));
      return res.status(502).json({ error: 'Não foi possível criar a doação mensal agora.', detail: apiDetail(r) });
    }
    const id = String(b.subscription_id);
    subs.set(id, { cents: d.cents, name: d.name, email: d.email, phone: d.phone, anonymous: d.anonymous, campanha: d.campaign, at: new Date().toISOString(), active: false });
    saveSubs();
    res.json({ id, brCode: b.qr_code, amount: d.cents / 100 });
  } catch (err) {
    console.error('Erro ao falar com a Flevopag (assinatura):', err.message);
    res.status(502).json({ error: 'Não foi possível criar a doação mensal agora. Tente novamente.' });
  }
});

// ---------- 4) doação mensal: status ----------
// A API não tem consulta de assinatura: "active" vem do aviso (webhook) da 1ª parcela paga.
app.get('/api/mensal/:id', (req, res) => {
  const id = String(req.params.id || '');
  if (!/^[\w-]{3,80}$/.test(id)) return res.status(400).json({ error: 'id inválido' });
  const sub = subs.get(id);
  res.json({ status: sub && sub.active ? 'active' : 'pending' });
});

// ---------- 5) webhook ----------
// A documentação não traz assinatura do webhook. Por isso:
//  - se WEBHOOK_TOKEN existir, só aceitamos chamadas com ?token=<ele>;
//  - Pix único: o aviso é só um gatilho; confirmamos consultando a API;
//  - assinatura: só aceitamos o que tem token E é de uma assinatura que nós criamos.
app.post('/api/pix/webhook', async (req, res) => {
  if (WEBHOOK_TOKEN && !safeEqual(req.query.token, WEBHOOK_TOKEN)) return res.sendStatus(401);
  res.sendStatus(200); // responder rápido
  const b = req.body || {};

  if (b.recurring_id) {
    if (!WEBHOOK_TOKEN) { console.warn('Aviso de assinatura ignorado: defina WEBHOOK_TOKEN.'); return; }
    const subId = String(b.recurring_id);
    const sub = subs.get(subId);
    if (!sub) { console.warn('Aviso de assinatura desconhecida ignorado:', subId); return; }
    if (mapStatus(b.status) !== 'paid') return;
    const txId = String(b.transaction_id || b.e2e_id || '');
    if (!txId) return;
    const first = !sub.active;
    if (recordDonation('MENSAL-' + subId + '-' + txId, sub.cents, first ? 'mensal-nova' : 'mensal', b.status, sub.campanha)) {
      sub.active = true;
      sub.activeAt = sub.activeAt || new Date().toISOString();
      saveSubs();
    }
    return;
  }

  const ref = String(b.external_id || '');
  if (!/^DOACAO-[\w-]{5,60}$/.test(ref)) return;
  try {
    const r = await flevo('/query?action=list_transactions&external_id=' + encodeURIComponent(ref));
    const list = Array.isArray(r.body) ? r.body : r.body?.data || r.body?.transactions || [];
    const tx = list[0];
    if (tx && mapStatus(tx.status) === 'paid') registerSingle(ref, tx);
  } catch (err) {
    console.error('Erro no webhook:', err.message);
  }
});

// ---------- 6) meta e doações recentes (dados REAIS) ----------
// raised = valor inicial + soma das doações confirmadas.
// recent = doações confirmadas nas últimas 24 h (só valor, tipo e hora, sem nome).
app.get('/api/meta', (req, res) => {
  let sumCents = 0;
  const byCamp = {};
  confirmed.forEach((v) => { sumCents += v.cents; if (v.campanha) byCamp[v.campanha] = (byCamp[v.campanha] || 0) + v.cents / 100; });
  const now = Date.now();
  const recent = Array.from(confirmed.values())
    .filter((v) => v.cents > 0 && now - Date.parse(v.at) < 24 * 3600 * 1000)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, 6)
    .map((v) => ({ amount: v.cents / 100, at: v.at, kind: v.kind }));
  res.set('Cache-Control', 'no-store');
  res.json({ goal: GOAL, raised: RAISED_BASE + sumCents / 100, min: MIN_REAIS, max: MAX_REAIS, mensalExigeCpf: MENSAL_EXIGE_CPF, campanhas: byCamp, recent });
});

app.listen(PORT, () => console.log('Servidor Pix rodando na porta ' + PORT));
