# Doação Pix — Patinhas de Esperança

Site de doação + servidor que fala com a API Pix da Flevopag.
A chave secreta fica só no servidor (arquivo `.env`), nunca na página.

```
public/index.html   a landing page
public/style.css    visual
public/config.js    TEXTOS e dados da ONG (é aqui que você preenche)
public/app.js       doação, QR Code, confirmação automática
public/video.mp4    SEU vídeo (você coloca aqui)
server.js           servidor: cria o Pix, consulta o status, recebe o webhook
```

## O que a página faz

- **Doar uma vez (Pix) ou todo mês (Pix Automático)**, na mesma janela, com abas. A mensal é a
  opção "Recomendada". Na mensal a pessoa paga a 1ª doação e autoriza as próximas no app do banco.
- **Só o nome é obrigatório** na doação única. E-mail, CPF/CNPJ e celular são opcionais e só são enviados
  à Flevopag se a pessoa preencher (nada é inventado). Na **mensal o CPF/CNPJ é exigido**, porque a
  documentação do Pix recorrente pede. Para testar sem essa exigência: `MENSAL_EXIGE_CPF=0` no `.env`.
- **QR Code** gerado no navegador a partir do Pix copia e cola.
- **Barra de meta** (`META_VALOR` e `ARRECADADO_INICIAL` no `.env`) e números ao lado.
- **Notificação no canto**: só doações **reais** confirmadas nas últimas 24 h, sem nome.
- **Popup de saída (downsell)**: uma vez por visita, se a pessoa escolheu um valor e fechou a janela
  ou tentou sair.
- **Seções que só aparecem se você preencher o `public/config.js`**: quem está por trás (CNPJ, contatos),
  Pix direto (chave para copiar), abrigos, custos, linha do tempo e depoimentos. Vazio = some.
- Barra fixa embaixo (Doar agora / Copiar Pix / Quero ajudar todo mês).

## Doação mensal: o que precisa estar certo

1. Defina `WEBHOOK_TOKEN` no `.env` (uma senha longa inventada por você).
2. No painel da Flevopag, configure o webhook com a URL do seu site **incluindo a senha**:
   `https://doe.seusite.com.br/api/pix/webhook?token=SUA_SENHA`
   (precisa de site público com HTTPS; no computador o aviso não chega e a mensal não confirma).
3. A API não tem consulta de status da assinatura. A tela de "ativa" depende do aviso da 1ª parcela paga.
4. O banco da pessoa precisa oferecer Pix Automático.
5. **Cancelar** a pedido do doador: pegue o código `SUB_...` em `assinaturas.json` (tem nome, e-mail e
   celular informados, nunca o CPF) e rode `npm run cancelar -- SUB_XXXX`. Cobranças já geradas e não
   pagas não são canceladas automaticamente (documentação da Flevopag).
6. LGPD: `assinaturas.json` guarda nome/e-mail/celular de quem doa. Proteja o arquivo e apague quando não precisar.

## Preencher o conteúdo (config.js)

Abra `public/config.js` e preencha com dados **verdadeiros**. Fotos: coloque em `public/img/` e use `'img/foto.jpg'`
(a página só carrega imagens do próprio site).

## Ver o Pix real funcionando no seu computador (sem VPS)

Só o servidor deste pacote gera Pix de verdade. A página do editor do Claude é uma prévia.
No Windows:

1. Instale o Node.js (versão "LTS") em https://nodejs.org
2. Descompacte o zip numa pasta, por exemplo `C:\doacao`
3. Clique com o botão direito dentro da pasta, "Abrir no Terminal", e rode, uma linha por vez:
```
copy .env.example .env
notepad .env
```
   No bloco de notas, cole sua chave em `FLEVOPAY_API_KEY=` (sem espaços), salve e feche.
4. Ainda no terminal:
```
npm install
npm run testar
npm start
```
5. Abra no navegador: http://localhost:3000 e gere um Pix.

No computador, o aviso automático (webhook) da Flevopag não chega, mas a página confirma o
pagamento do mesmo jeito, porque ela consulta o status sozinha a cada 3 segundos.

## Testar a chave e a API em 1 minuto (antes de tudo)

Com o `.env` preenchido (veja o passo 4 abaixo), no computador ou na VPS:

```
npm install
npm run testar
```
Isso só lê: confirma se a URL responde e se a chave é aceita. Para testar também a criação
de um Pix de R$ 20 (se você pagar, o dinheiro cai na sua conta):
```
npm run testar -- --criar --nome="Seu Nome"
```
Só o nome é enviado. Se a Flevopag recusar um Pix sem CPF/e-mail/celular, a mensagem aparece aqui
(e no terminal do servidor): me mande para eu ajustar (por exemplo, tornar o CPF obrigatório de novo).

## Instalar na VPS (Ubuntu/Debian)

Troque `doe.seusite.com.br` pelo seu domínio. O domínio precisa apontar (registro A) para o IP da VPS.

**1. Node.js 20 e ferramentas**
```
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs nginx certbot python3-certbot-nginx
sudo npm install -g pm2
```

**2. Enviar os arquivos** (descompacte em `/var/www/doacao`)
```
sudo mkdir -p /var/www/doacao && sudo chown $USER /var/www/doacao
unzip pix-backend.zip -d /var/www/doacao
cd /var/www/doacao && npm install --omit=dev
```

**3. Vídeo**: copie o arquivo para `/var/www/doacao/public/video.mp4`.

**4. Configurar a chave**
```
cp .env.example .env
nano .env
chmod 600 .env
```
Preencha `WEBHOOK_TOKEN` e `FLEVOPAY_API_KEY` com uma chave **nova** (gere em "Configurações e API"; a antiga foi
exposta numa conversa) e `PUBLIC_BASE_URL=https://doe.seusite.com.br`. A URL base da API já vem preenchida.

**5. Ligar o servidor**
```
pm2 start npm --name doacao -- start
pm2 save && pm2 startup
```

**6. Nginx + HTTPS**
Crie `/etc/nginx/sites-available/doacao`:
```
server {
  server_name doe.seusite.com.br;
  client_max_body_size 1m;
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```
```
sudo ln -s /etc/nginx/sites-available/doacao /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d doe.seusite.com.br
```
Libere só as portas 22, 80 e 443 no firewall. A porta 3000 não deve ficar aberta para fora.

**7. Avisar a Flevopag do webhook**
No painel, use `https://doe.seusite.com.br/api/pix/webhook?token=SUA_SENHA` (a mesma do `WEBHOOK_TOKEN`).
O servidor também envia isso em cada Pix único como `postback_url`.

## Antes de divulgar

1. Preencha o `public/config.js` (CNPJ, contatos, chave Pix etc.). Confira a página inteira no celular e no computador.
2. Faça **um Pix real de R$ 20** e confira: QR Code aparece, o app do banco mostra o nome certo,
   a página confirma sozinha, e a doação cai em `doacoes-confirmadas.jsonl`.
3. Veja o log: `pm2 logs doacao`.

## Como funciona

| Rota | O que faz |
|---|---|
| `POST /api/pix/charges` | Recebe valor e dados do doador, cria a cobrança na Flevopag e devolve o QR Code e o copia e cola |
| `GET /api/pix/charges/:id` | Devolve `pending`, `paid` ou `failed` (a página consulta a cada 3 s) |
| `POST /api/mensal` | Cria a doação mensal (Pix recorrente) e devolve o copia e cola |
| `GET /api/mensal/:id` | `pending` ou `active` (ativa quando o webhook confirma a 1ª parcela) |
| `POST /api/pix/webhook` | Aviso da Flevopag. Exige `?token=`. Pix único: confirma consultando a API. Mensal: só aceita assinaturas que o próprio servidor criou |
| `GET /api/meta` | Meta, faixa de valores e doações reais recentes |

- Valor aceito: `VALOR_MIN` a `VALOR_MAX` do `.env` (hoje R$ 20 a R$ 300), validado de novo no servidor.
- A documentação não traz assinatura no webhook; por isso a confirmação é sempre por consulta.
- Doações confirmadas ficam em `doacoes-confirmadas.jsonl` (uma por linha). Em `server.js`, em
  `recordDonation`, há um ponto marcado para enviar e-mail de recibo (hoje não envia nada; o comprovante é o do banco).
- A documentação não cita ambiente de testes. O teste real é o Pix de R$ 20.

## Testado

Com uma Flevopag simulada: valores fora da faixa, Pix só com nome, Pix único até "pago", mensal até "ativa"
(webhook sem senha recusado, assinatura desconhecida ignorada), meta somando, downsell, seções vazias
escondidas e visíveis, celular (390 px) e computador sem rolagem lateral.
**Não foi testado com a Flevopag real**: formato exato das respostas e das mensagens de erro da API, e se
ela aceita Pix sem e-mail/CPF/celular, só se descobre com `npm run testar -- --criar --nome="Seu Nome"`.

## Pix único sem os dados do doador

Se a Flevopag recusar o Pix quando a pessoa não informa e-mail, CPF e celular, preencha no `.env`
`PAGADOR_PADRAO_EMAIL`, `PAGADOR_PADRAO_CPF` e `PAGADOR_PADRAO_TELEFONE` com dados **reais seus ou da ONG**.
O servidor usa esses dados só no Pix único, quando o doador deixa em branco (ou marca "Prefiro não informar").
Ele nunca inventa CPF, e-mail ou telefone. Na doação mensal não se aplica: o CPF é do próprio doador.
Confirme com a Flevopag que esse uso é permitido na sua conta.

## Fotos e vídeos dos animais

No `public/config.js` há dois campos novos, `fotos` e `videos`. Vazios, as seções não aparecem.
- Fotos: coloque os arquivos em `public/img/` e escreva `{ src: 'img/rex.jpg', legenda: 'Rex' }`. Toque/clique amplia.
- Vídeos: coloque os arquivos `.mp4` em `public/videos/` e escreva `{ arquivo: 'videos/joana.mp4', capa: 'img/joana.jpg', nome: 'Joana', subtitulo: 'Voluntária', detalhe: 'Teresina, PI' }`. `capa` é opcional.
- Prefira vídeos leves (até uns 15 MB cada, formato vertical) para carregar rápido no celular.
- Use só imagens e vídeos que você tem autorização para publicar.

## Outras campanhas (mesmo Pix)

No `public/config.js`, o campo `campanhas` cria uma lista de cartões (foto, título, categoria, barra de meta). Clicar no cartão abre a página da campanha (foto grande, história e botão Doar), que abre a mesma janela de doação
e o Pix cai na mesma conta; o servidor só marca de qual campanha veio (`doacoes-confirmadas.jsonl`, campo `campanha`) e a barrinha
de cada campanha soma o `arrecadado` que você informar + as doações novas confirmadas. Use só casos e fotos REAIS da sua ONG,
com autorização. Não use fotos nem histórias de outros sites ou de outras pessoas.

## Ver todas as seções (modo exemplo)

Abra `http://localhost:3000/?demo=1`. A página aparece com conteúdo de EXEMPLO (campanhas, fotos, vídeos, transparência etc.)
só para você ver o layout. O Pix fica desligado nesse modo. Sem `?demo=1`, só aparece o que você preencheu no `public/config.js`.
