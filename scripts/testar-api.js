// Teste rápido da Flevopag. Rode no seu computador ou na VPS (precisa do .env preenchido).
//
//   npm run testar
//       Só LÊ: confere se a URL responde e se a chave é aceita. Não cria cobrança.
//
//   npm run testar -- --criar --nome="Seu Nome"
//       (só o nome é obrigatório; acrescente --cpf= --tel= --email= para testar com mais dados)
//       Cria UM Pix de R$ 20,00 de teste e mostra o que a Flevopag devolveu.
//       Se você pagar esse Pix, o dinheiro cai normalmente na sua conta.

const KEY = process.env.FLEVOPAY_API_KEY;
const BASE = (process.env.FLEVOPAY_BASE_URL || '').replace(/\/$/, '');
const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, ...v] = a.replace(/^--/, '').split('=');
  return [k, v.length ? v.join('=') : true];
}));

function fail(msg) { console.error('\n✖ ' + msg + '\n'); process.exit(1); }
const mask = (k) => (k ? k.slice(0, 12) + '…' + k.slice(-4) : '(vazia)');

async function call(path, opts = {}) {
  const res = await fetch(BASE + path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', 'X-API-Key': KEY },
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) {}
  return { status: res.status, json, text };
}

(async () => {
  if (!KEY || KEY.includes('cole_aqui')) fail('FLEVOPAY_API_KEY não está preenchida no .env');
  if (!BASE) fail('FLEVOPAY_BASE_URL não está preenchida no .env');
  console.log('URL base:', BASE);
  console.log('Chave   :', mask(KEY));

  // 1) leitura: confere URL e chave
  let r;
  try {
    r = await call('/query?action=list_transactions&external_id=TESTE-LEITURA');
  } catch (e) {
    fail('Não consegui falar com ' + BASE + ' (' + e.message + '). Confira a URL e se a VPS/computador tem internet.');
  }
  if (r.status === 401) fail('401: chave recusada. Confira a chave e se a loja está ativa no painel da Flevopag.');
  if (r.status >= 400) fail('A API respondeu ' + r.status + ': ' + r.text.slice(0, 300));
  console.log('✔ A API respondeu e aceitou a chave (http ' + r.status + ').');

  if (!args.criar) {
    console.log('\nPara testar a criação de um Pix de R$ 20, rode de novo com --criar (veja o topo deste arquivo).');
    return;
  }

  // 2) criação de um Pix de R$ 20
  const cpf = String(args.cpf || '').replace(/\D/g, '');
  const tel = String(args.tel || '').replace(/\D/g, '');
  // Só o nome é necessário aqui: o teste mostra se a Flevopag aceita o Pix SEM e-mail/CPF/celular.
  if (!args.nome) fail('Para --criar, informe ao menos --nome="Seu Nome" (e, se quiser, --cpf= --tel= --email=).');
  const customer = { name: String(args.nome) };
  if (args.email) customer.email = String(args.email);
  if (cpf) customer.document = cpf;
  if (tel) customer.phone = tel;
  const reference = 'TESTE-' + Date.now();
  const c = await call('/transaction', {
    method: 'POST',
    body: JSON.stringify({
      amount: 2000,
      description: 'Teste de integração - Até o Último Latido',
      reference,
      source: 'api_externa',
      customer,
    }),
  });
  if (c.status >= 400 || !c.json) fail('Falha ao criar: http ' + c.status + ' ' + c.text.slice(0, 400));

  const checks = {
    qr_code: !!c.json.qr_code,
    qr_code_base64: typeof c.json.qr_code_base64 === 'string' && c.json.qr_code_base64.startsWith('data:image/'),
    expires_at: !!c.json.expires_at,
  };
  console.log('\nResposta da criação (campos que o site usa):');
  for (const [k, ok] of Object.entries(checks)) console.log('  ' + (ok ? '✔' : '✖') + ' ' + k);
  if (!checks.qr_code) {
    console.log('\nResposta completa, para eu ajustar o servidor:\n' + JSON.stringify(c.json, null, 2).slice(0, 1500));
    fail('A resposta não veio no formato da documentação.');
  }
  console.log('\nPix copia e cola (R$ 20,00):\n' + c.json.qr_code);

  // 3) consulta de status da cobrança criada
  const s = await call('/query?action=list_transactions&external_id=' + encodeURIComponent(reference));
  const list = Array.isArray(s.json) ? s.json : s.json?.data || s.json?.transactions || [];
  console.log('\nConsulta de status pela referência:', list[0] ? 'status = ' + list[0].status : 'não encontrou a cobrança (' + s.text.slice(0, 200) + ')');
  console.log('\nSe você pagar esse Pix, o site passa a reconhecer "paid" automaticamente.');
})();
