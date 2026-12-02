// Cancela uma doação mensal na Flevopag.
//
//   npm run cancelar -- SUB_XXXXXXXX
//
// Use quando um doador pedir para cancelar (por WhatsApp/e-mail). O código SUB_... aparece no
// arquivo assinaturas.json, junto com nome, e-mail e celular de quem doa.
// Atenção: pela documentação, cobranças que já foram geradas e ainda não foram pagas NÃO são
// canceladas automaticamente.

const KEY = process.env.FLEVOPAY_API_KEY;
const BASE = (process.env.FLEVOPAY_BASE_URL || '').replace(/\/$/, '');
const id = process.argv[2];

if (!KEY || !BASE) { console.error('\n✖ Falta FLEVOPAY_API_KEY / FLEVOPAY_BASE_URL no .env\n'); process.exit(1); }
if (!id || !/^[\w-]{3,80}$/.test(id)) { console.error('\n✖ Informe o código da assinatura. Ex.: npm run cancelar -- SUB_123456\n'); process.exit(1); }

(async () => {
  const res = await fetch(BASE + '/pix_recurring.php', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'X-API-Key': KEY },
    body: JSON.stringify({ action: 'cancel', subscription_id: id }),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) {}
  if (res.ok && json && json.success) {
    console.log('\n✔ ' + (json.message || 'Assinatura cancelada.') + '\n');
    return;
  }
  console.error('\n✖ Não consegui cancelar (http ' + res.status + '): ' + text.slice(0, 300) + '\n');
  process.exit(1);
})().catch((e) => { console.error('\n✖ ' + e.message + '\n'); process.exit(1); });
