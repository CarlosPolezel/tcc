// Serviços e profissionais fictícios usados na demonstração local.
const servicos = [
  { id: 'corte', titulo: 'Corte de cabelo', profissional: 'Ana Lima', categoria: 'Beleza', preco: 40, minutos: 30,
    descricao: 'Corte na tesoura ou na máquina, com acabamento e finalização.' },
  { id: 'informatica', titulo: 'Aula de informática', profissional: 'Pedro Alves', categoria: 'Aulas', preco: 55, minutos: 60,
    descricao: 'Prática individual de e-mail, arquivos e ferramentas do computador.' },
  { id: 'montagem', titulo: 'Montagem de móveis', profissional: 'Rui Santos', categoria: 'Casa', preco: 90, minutos: 90,
    descricao: 'Montagem e ajuste de uma peça de mobiliário de pequeno porte.' },
  { id: 'penteado', titulo: 'Penteado', profissional: 'Ana Lima', categoria: 'Beleza', preco: 85, minutos: 60,
    descricao: 'Preparação e fixação de um penteado para festas e eventos.' },
  { id: 'matematica', titulo: 'Reforço de matemática', profissional: 'Luiza Costa', categoria: 'Aulas', preco: 60, minutos: 60,
    descricao: 'Aula individual com revisão do conteúdo e resolução de exercícios.' },
  { id: 'prateleira', titulo: 'Instalação de prateleira', profissional: 'Rui Santos', categoria: 'Casa', preco: 65, minutos: 45,
    descricao: 'Medição, nivelamento e fixação de uma prateleira na parede.' }
];
const retratos = { 'Ana Lima': 'ana', 'Pedro Alves': 'pedro', 'Rui Santos': 'rui', 'Luiza Costa': 'luiza' };
const $ = id => document.getElementById(id);
const chave = 'servicoja.esboco.v1';
const pedidos = () => JSON.parse(localStorage.getItem(chave) || '[]');
const salvar = lista => localStorage.setItem(chave, JSON.stringify(lista));
const preco = valor => valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const hora = minutos => [Math.floor(minutos / 60), minutos % 60].map(n => String(n).padStart(2, '0')).join(':');
const dataLocal = data => [data.getFullYear(), String(data.getMonth() + 1).padStart(2, '0'), String(data.getDate()).padStart(2, '0')].join('-');
const diaUtil = data => [1, 2, 3, 4, 5].includes(data.getDay());
const dataBR = data => data.split('-').reverse().join('/');
let categoria = 'Todos';
let aba = 'hoje';
let atual;
let inicio;

function elemento(tag, texto, classe) {
  const item = document.createElement(tag);
  item.textContent = texto;
  if (classe) item.className = classe;
  return item;
}

function opcao(texto, ativo, acao) {
  const botao = elemento('button', texto);
  botao.type = 'button';
  botao.setAttribute('aria-pressed', ativo);
  botao.onclick = acao;
  return botao;
}

function identidade(servico) {
  const bloco = elemento('div', '', 'identity');
  const iniciais = servico.profissional.split(' ').map(parte => parte[0]).join('');
  const avatar = elemento('span', iniciais, 'avatar');
  avatar.setAttribute('aria-hidden', 'true');
  if (retratos[servico.profissional]) {
    const imagem = document.createElement('img');
    imagem.alt = '';
    imagem.src = 'avatares/' + retratos[servico.profissional] + '.svg';
    imagem.onerror = () => imagem.remove();
    avatar.append(imagem);
  }
  const texto = elemento('div', '');
  texto.append(elemento('h3', servico.profissional), elemento('small', servico.categoria));
  bloco.append(avatar, texto);
  return bloco;
}

function detalhes(servico) {
  const linha = elemento('div', '', 'facts');
  linha.append(elemento('strong', preco(servico.preco), 'price'), elemento('span', servico.minutos + ' min', 'duration'));
  return linha;
}

function estadoVazio(icone, titulo, descricao, rotulo, acao) {
  const bloco = elemento('div', '', 'empty');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const uso = document.createElementNS(svg.namespaceURI, 'use');
  uso.setAttribute('href', '#icon-' + icone);
  svg.setAttribute('aria-hidden', 'true');
  svg.append(uso);
  const botao = elemento('button', rotulo);
  botao.type = 'button';
  botao.onclick = acao;
  bloco.append(svg, elemento('h3', titulo), elemento('p', descricao, 'muted'), botao);
  return bloco;
}

function catalogo() {
  const categorias = ['Todos', ...new Set(servicos.map(s => s.categoria))];
  $('categorias').replaceChildren(...categorias.map(c => opcao(c, c === categoria, () => {
    categoria = c;
    catalogo();
    $('categorias').querySelector('[aria-pressed=true]').focus();
  })));
  const busca = $('busca').value.trim().toLocaleLowerCase('pt-BR');
  const cards = servicos.filter(s => (categoria === 'Todos' || s.categoria === categoria) &&
    s.titulo.toLocaleLowerCase('pt-BR').includes(busca)).map(s => {
    const card = elemento('article', '', 'service-card');
    const link = elemento('a', 'Ver horários', 'action');
    link.href = '#servico/' + s.id;
    link.setAttribute('aria-label', 'Ver horários para ' + s.titulo);
    const corpo = elemento('div', '', 'card-body');
    corpo.append(elemento('h3', s.titulo), elemento('p', s.descricao, 'muted'));
    const rodape = elemento('div', '', 'card-foot');
    rodape.append(detalhes(s), link);
    card.append(identidade(s), corpo, rodape);
    return card;
  });
  $('contagem').textContent = cards.length === 1 ? '1 serviço' : cards.length + ' serviços';
  const limpar = () => {
    categoria = 'Todos';
    $('busca').value = '';
    catalogo();
    $('busca').focus();
  };
  $('cards').replaceChildren(...(cards.length ? cards : [estadoVazio('busca', 'Nenhum serviço encontrado',
    'Tente outro título ou remova os filtros.', 'Limpar filtros', limpar)]));
}

function vagas(data) {
  if (!data || !diaUtil(new Date(data + 'T12:00'))) return [];
  const ocupados = pedidos().filter(p => p.profissional === atual.profissional && p.data === data && p.status !== 'Cancelado');
  const livres = [];
  for (let t = 480; t + atual.minutos <= 1080; t += 30) {
    if (new Date(data + 'T' + hora(t)) <= new Date()) continue;
    if (!ocupados.some(p => t < p.fim && t + atual.minutos > p.inicio)) livres.push(t);
  }
  return livres;
}

function horarios() {
  const livres = vagas($('data').value);
  if (!livres.includes(inicio)) inicio = null;
  $('cliente').hidden = inicio === null;
  $('horarios').replaceChildren();
  if (!livres.length) $('horarios').append(estadoVazio('agenda', 'Sem horários disponíveis',
    'Consulte outro dia útil.', 'Escolher outra data', () => $('data').focus()));
  for (const turno of ['Manhã', 'Tarde']) {
    const grupo = livres.filter(t => (t < 720) === (turno === 'Manhã'));
    if (!grupo.length) continue;
    const opcoes = elemento('div', '', 'choices');
    for (const t of grupo) {
      opcoes.append(opcao(hora(t), inicio === t, () => {
        inicio = t;
        horarios();
        $('horarios').querySelector('[aria-pressed=true]').focus();
      }));
    }
    $('horarios').append(elemento('h3', turno), opcoes);
  }
  if (inicio !== null) $('intervalo').textContent = 'Das ' + hora(inicio) + ' às ' + hora(inicio + atual.minutos);
}

function reservar(evento) {
  evento.preventDefault();
  const data = $('data').value;
  if (!vagas(data).includes(inicio)) {
    $('aviso').textContent = 'Esse horário ficou indisponível. Escolha outro.';
    horarios();
    return;
  }
  const pedido = { id: crypto.randomUUID(), profissional: atual.profissional, titulo: atual.titulo, data, inicio,
    fim: inicio + atual.minutos, nome: $('nome').value.trim(), telefone: $('telefone').value.trim(), status: 'Pendente' };
  if (!pedido.nome || !pedido.telefone) {
    $('aviso').textContent = 'Preencha o nome e o telefone fictícios.';
    return;
  }
  salvar([...pedidos(), pedido]);
  $('pedido').hidden = true;
  $('aviso').textContent = 'Solicitação enviada para ' + dataBR(data) + ', das ' + hora(inicio) + ' às ' + hora(pedido.fim) + '. Aguardando confirmação.';
}

function agenda() {
  $('agenda-titulo').textContent = aba === 'hoje'
    ? new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' }).format(new Date())
    : 'Solicitações pendentes';
  const lista = pedidos().filter(p => p.profissional === $('profissional').value &&
    (aba === 'hoje' ? p.data === dataLocal(new Date()) : p.status === 'Pendente'));
  lista.sort((a, b) => a.data.localeCompare(b.data) || a.inicio - b.inicio);
  for (const botao of $('abas').children) botao.setAttribute('aria-pressed', botao.dataset.tab === aba);
  $('atendimentos').replaceChildren();
  if (!lista.length) {
    const hoje = aba === 'hoje';
    $('atendimentos').append(estadoVazio('agenda', hoje ? 'Nenhum atendimento hoje' : 'Nenhuma solicitação pendente',
      hoje ? 'Confira se há pedidos para os próximos dias.' : 'Os próximos pedidos deste profissional aparecerão aqui.',
      hoje ? 'Ver solicitações' : 'Ver agenda de hoje', () => {
        const proxima = hoje ? 'pendentes' : 'hoje';
        const botao = $('abas').querySelector('[data-tab="' + proxima + '"]');
        botao.click();
        botao.focus();
      }));
  }
  for (const p of lista) {
    const card = elemento('article', '');
    card.append(elemento('small', dataBR(p.data)), elemento('span', p.status, 'badge ' + p.status.toLowerCase()), elemento('h2', hora(p.inicio) + ' – ' + hora(p.fim)),
      elemento('p', p.titulo + ' · ' + p.nome));
    if (p.status === 'Pendente') {
      const acoes = elemento('div', '', 'choices');
      for (const [rotulo, status] of [['Confirmar', 'Confirmado'], ['Cancelar', 'Cancelado']]) {
        const botao = elemento('button', rotulo, status === 'Cancelado' ? 'danger' : 'action');
        botao.onclick = () => {
          salvar(pedidos().map(item => item.id === p.id && item.status === 'Pendente' ? { ...item, status } : item));
          agenda();
          $('atendimentos').prepend(elemento('p', p.titulo + ' · ' + p.nome + ' — ' + status));
        };
        acoes.append(botao);
      }
      card.append(acoes);
    }
    $('atendimentos').append(card);
  }
}

function navegar() {
  atual = servicos.find(s => location.hash === '#servico/' + s.id);
  const tela = atual ? 'reserva' : location.hash === '#agenda' ? 'agenda' : 'catalogo';
  for (const secao of document.querySelectorAll('main > section')) secao.hidden = secao.id !== tela;
  document.body.dataset.screen = tela;
  document.title = 'ServiçoJá · ' + $(tela).querySelector('h1').textContent;
  document.querySelector('.back').hidden = !atual;
  for (const link of document.querySelectorAll('[data-route]')) {
    if (link.dataset.route === tela) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (atual) {
    const dia = new Date();
    while (!diaUtil(dia) || !vagas(dataLocal(dia)).length) dia.setDate(dia.getDate() + 1);
    $('pedido').reset();
    $('pedido').hidden = false;
    $('aviso').textContent = '';
    $('data').min = dataLocal(new Date());
    $('data').value = dataLocal(dia);
    inicio = null;
    $('resumo').replaceChildren(identidade(atual), elemento('h2', atual.titulo), elemento('p', atual.descricao, 'muted'), detalhes(atual));
    horarios();
  } else if (tela === 'agenda') agenda();
  else catalogo();
  window.scrollTo(0, 0);
}

for (const nome of new Set(servicos.map(s => s.profissional))) $('profissional').add(new Option(nome, nome));
$('profissional').onchange = agenda;
$('busca').oninput = catalogo;
$('data').onchange = () => { inicio = null; horarios(); };
$('pedido').onsubmit = reservar;
for (const botao of $('abas').children) botao.onclick = () => { aba = botao.dataset.tab; agenda(); };
window.addEventListener('hashchange', navegar);
window.addEventListener('storage', event => {
  if (event.key !== chave) return;
  if (!$('agenda').hidden) agenda();
  if (!$('reserva').hidden && !$('pedido').hidden) horarios();
});
navegar();
