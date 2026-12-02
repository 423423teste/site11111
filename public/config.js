/* ============================================================================
   CONTEÚDO DA PÁGINA — é só este arquivo que você edita para preencher a página.

   Regra: SEÇÃO VAZIA NÃO APARECE. Preencheu, aparece; deixou "" ou [], some.
   Preencha só com informações verdadeiras da ONG (quem doa confere!).
   Imagens: coloque os arquivos na pasta public/img/ e escreva 'img/nome.jpg'.
   ============================================================================ */
window.SITE = {
  nome: 'Patinhas de Esperança',
  slogan: 'Enquanto houver vida, haverá esperança.',
  missao: 'Resgatar, cuidar e dar uma nova oportunidade aos animais que precisam de ajuda.',

  // Números do topo (aparecem junto da barra de meta). Apague a linha para esconder.
  numeros: [
    { valor: '4.728', rotulo: 'animais resgatados' },
    { valor: '1.451', rotulo: 'adoções realizadas' },
    { valor: '359', rotulo: 'animais em tratamento hoje', tratamento: true },
  ],

  // "Quem está por trás da campanha" — preencha o que tiver; o que ficar vazio não aparece.
  organizacao: {
    razaoSocial: '',          // ex.: 'Associação Patinhas de Esperança'
    cnpj: '',                 // ex.: '00.000.000/0001-00'
    cnpjDocumento: '',        // link ou arquivo do cartão CNPJ. ex.: 'img/cartao-cnpj.pdf'
    endereco: '',             // ex.: 'Rua X, 123 - Bairro - Cidade/UF'
    enderecoLink: '',         // link do Google Maps (opcional)
    whatsapp: '',             // só números com DDD. ex.: '86999998888'
    email: '',                // ex.: 'contato@seudominio.com.br'
    instagram: '',            // ex.: 'https://instagram.com/seuperfil'
    facebook: '',
  },

  // "Prefere doar direto pelo Pix?" — a chave da ONG, para copiar. Vazio = a seção some.
  pix: {
    chave: '',                // ex.: o CNPJ ou e-mail cadastrado como chave Pix
    tipo: '',                 // ex.: 'CNPJ', 'E-mail', 'Celular', 'Chave aleatória'
    recebedor: '',            // nome que aparece no banco ao pagar
  },

  // Frases curtas da faixa de confiança, abaixo do botão do topo. Só o que for verdade.
  // ex.: ['CNPJ verificado', 'Doação via Pix', 'Atendimento no WhatsApp']
  confianca: ['Doação via Pix', 'Confirmação na hora'],

  // Links do rodapé, coluna "Legal". Só com páginas que existem. ex.: { texto: 'Política de Privacidade', url: 'privacidade.html' }
  legal: [],

  // Outras campanhas dentro da mesma página, todas com o mesmo Pix. Use SÓ animais e casos REAIS da sua ONG,
  // com fotos suas ou com autorização. Nunca use fotos/casos de outras pessoas ou de outros sites.
  //   id: letras minúsculas e números (sem espaço), único.   meta e arrecadado: em reais (opcionais).
  //   'arrecadado' é o valor que a campanha já tinha ANTES; o site soma as doações novas confirmadas.
  //   categoria (ex.: 'Animais') e historia (texto da página da campanha; quebre parágrafos com \n) são opcionais.
  // ex.: { id: 'rex', titulo: 'Cirurgia do Rex', categoria: 'Animais', foto: 'img/rex.jpg', descricao: 'Resgatado com a pata quebrada.', historia: 'Texto completo...', meta: 5000, arrecadado: 0 }
  campanhas: [],

  // Fotos dos animais que precisam de ajuda (galeria; toque amplia). Coloque os arquivos em public/img/.
  // ex.: { src: 'img/rex.jpg', legenda: 'Rex, resgatado com sarna' }
  fotos: [],

  // Vídeos curtos (estilo depoimento, vertical). Coloque os arquivos em public/videos/.
  // capa é opcional (imagem de capa); sem capa, aparece o 1º quadro do vídeo.
  // ex.: { arquivo: 'videos/joana.mp4', capa: 'img/joana.jpg', nome: 'Joana', subtitulo: 'Voluntária', detalhe: 'Teresina, PI' }
  videos: [],

  // Quem recebe a ajuda (carrossel). foto é opcional.
  // ex.: { nome: 'Abrigo Fulano', local: 'Cidade, UF', texto: 'Cuida de 40 animais...', foto: 'img/abrigo1.jpg' }
  abrigos: [],

  // "Para onde vai cada real" — tabela de custos do mês. ex.: { item: 'Ração', valor: 17400 }
  custos: [],

  // Linha do tempo. ex.: { quando: 'Out 2026', titulo: 'Reforma do canil', texto: '...' }
  atualizacoes: [],

  // Depoimentos reais, com autorização de quem falou. ex.: { nome: 'Joana', cargo: 'Voluntária', texto: '...', foto: 'img/joana.jpg' }
  depoimentos: [],
};
