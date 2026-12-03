let servicos = [];
let cidades = [];
let cidadeSelecionada = localStorage.getItem('cidadeCatalogo') || '';
let consultaCatalogo = 0;
const retratos = { 'Ana Lima': 'ana', 'Pedro Alves': 'pedro', 'Rui Santos': 'rui', 'Luiza Costa': 'luiza' };
const $ = id => document.getElementById(id);
async function api(caminho, metodo = 'GET', dados) {
  const headers = metodo === 'GET' ? {} : { 'X-ServicoJa': '1', 'Content-Type': 'application/json' };
  const resposta = await fetch('/api' + caminho, {
    method: metodo, headers, credentials: 'same-origin', cache: 'no-store', body: JSON.stringify(dados),
  });
  if (!resposta.ok) {
    const mensagem = await resposta.json().catch(() => ({}));
    const erro = new Error(mensagem.erro || 'Não foi possível concluir a solicitação.');
    erro.status = resposta.status;
    throw erro;
  }
  return resposta.status === 204 ? null : resposta.json();
}
const fuso = 'America/Sao_Paulo';
const hoje = () => new Intl.DateTimeFormat('sv-SE', { timeZone: fuso }).format(new Date());
const formatarHora = data => new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: fuso }).format(new Date(data));
let consultaAgenda = 0;
let consultaHorarios = 0;
let navegacao = 0;
const preco = valor => valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const hora = minutos => [Math.floor(minutos / 60), minutos % 60].map(n => String(n).padStart(2, '0')).join(':');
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
  if (servico.cidade) texto.append(elemento('small', servico.cidade));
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
  if (!cidadeSelecionada) {
    $('contagem').textContent = cidades.length ? 'Escolha sua cidade para ver os serviços' : 'Nenhuma cidade com serviços cadastrados';
    $('cards').replaceChildren(estadoVazio('busca', cidades.length ? 'Encontre serviços perto de você' : 'Ainda não há cidades disponíveis',
      cidades.length ? 'Selecione sua cidade para filtrar o catálogo.' : 'Os serviços aparecerão quando os prestadores informarem sua cidade.',
      'Selecionar cidade', () => $('cidade-cliente').focus()));
    return;
  }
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
  if (!servicos.length) {
    $('cards').replaceChildren(estadoVazio('busca', 'Nenhum serviço nesta cidade',
      'Escolha outra cidade ou volte mais tarde.', 'Trocar cidade', () => $('cidade-cliente').focus()));
    return;
  }
  const limpar = () => {
    categoria = 'Todos';
    $('busca').value = '';
    catalogo();
    $('busca').focus();
  };
  $('cards').replaceChildren(...(cards.length ? cards : [estadoVazio('busca', 'Nenhum serviço encontrado',
    'Tente outro título ou remova os filtros.', 'Limpar filtros', limpar)]));
}

async function carregarServicos(cidade) {
  const consulta = ++consultaCatalogo;
  $('contagem').textContent = 'Carregando serviços…';
  $('cards').replaceChildren();
  try {
    const dados = await api('/servicos?cidade=' + encodeURIComponent(cidade));
    if (consulta !== consultaCatalogo || cidade !== cidadeSelecionada) return;
    servicos = dados.map(s => ({ ...s, id: s._id, profissional: s.prestador.nome, cidade: s.prestador.cidade, minutos: s.duracao }));
    categoria = 'Todos';
    catalogo();
  } catch (erro) {
    if (consulta !== consultaCatalogo) return;
    $('contagem').textContent = 'Não foi possível carregar os serviços.';
    $('cards').replaceChildren(elemento('p', erro.message, 'empty'));
  }
}

async function carregarHorarios(proxima = false) {
  const consulta = ++consultaHorarios;
  inicio = null;
  $('cliente').hidden = true;
  $('horarios').textContent = 'Consultando horários…';
  try {
    const resposta = await api('/servicos/' + atual.id + '/disponibilidade?data=' + $('data').value + (proxima === true ? '&proxima=1' : ''));
    if (consulta !== consultaHorarios) return;
    $('data').value = resposta.data;
    const { dias, inicio: abertura, fim } = resposta.expediente;
    const nomes = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
    $('exp-resumo').textContent = dias.map(d => nomes[d]).join(', ') + ' · ' + abertura + ' às ' + fim;
    horarios(resposta.horarios.map(h => Number(h.slice(0, 2)) * 60 + Number(h.slice(3))));
  } catch (erro) {
    if (consulta === consultaHorarios) $('horarios').textContent = erro.message;
  }
}

function horarios(livres) {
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
        horarios(livres);
        $('horarios').querySelector('[aria-pressed=true]').focus();
      }));
    }
    $('horarios').append(elemento('h3', turno), opcoes);
  }
  if (inicio !== null) $('intervalo').textContent = 'Das ' + hora(inicio) + ' às ' + hora(inicio + atual.minutos);
}

async function reservar(evento) {
  evento.preventDefault();
  if (inicio === null) return;
  const rota = navegacao;
  const botao = evento.submitter;
  botao.disabled = true;
  const data = $('data').value;
  const horario = hora(inicio);
  try {
    const resultado = await api('/agendamentos', 'POST', { servicoId: atual.id, nomeCliente: $('nome').value,
      telefoneCliente: $('telefone').value, data, horario });
    if (rota !== navegacao) return;
    $('pedido').hidden = true;
    $('pagamento').hidden = false;
    $('pix-aviso').textContent = '';
    if (resultado.pagamento) {
      $('pix-valor').textContent = preco(resultado.pagamento.valor);
      $('pix-qrcode').src = resultado.pagamento.qrcode;
      $('pix-copia-cola').value = resultado.pagamento.payload;
      $('copiar-pix').hidden = false;
    } else {
      $('pix-valor').textContent = preco(0);
      $('pix-qrcode').hidden = true;
      $('pix-copia-cola').hidden = true;
      $('copiar-pix').hidden = true;
      $('pix-aviso').textContent = 'Este serviço não possui cobrança.';
    }
    $('aviso').textContent = 'Solicitação enviada para ' + dataBR(data) + ' às ' + horario + '. Aguardando confirmação.';
  } catch (erro) {
    if (rota !== navegacao) return;
    $('aviso').textContent = erro.message;
    if (erro.status === 409) await carregarHorarios();
  } finally { botao.disabled = false; }
}

function mostrarLogin(mensagem = '') {
  $('cadastro').hidden = true;
  $('cadastro').reset();
  $('form-servico').reset();
  $('form-servico').hidden = true;
  $('lista-servicos').replaceChildren();
  $('servico-aviso').textContent = '';
  $('atendimentos').replaceChildren();
  $('painel').hidden = true;
  $('profissional').textContent = '';
  $('autenticacao').hidden = false;
  $('login-aviso').textContent = mensagem;
}

let perfilAtual;
let cidadePrestadorAtual = '';
async function agenda() {
  const cliente = perfilAtual === 'cliente';
  const consulta = ++consultaAgenda;
  const gerenciar = !cliente && aba === 'servicos';
  $('gestao-servicos').hidden = !gerenciar;
  const configurar = !cliente && aba === 'expediente';
  $('expediente').hidden = !configurar;
  const configurarCidade = !cliente && aba === 'cidade';
  $('config-cidade').hidden = !configurarCidade;
  $('agenda-titulo').hidden = gerenciar || configurar || configurarCidade;
  $('atendimentos').hidden = gerenciar || configurar || configurarCidade;
  for (const botao of $('abas').children) botao.setAttribute('aria-pressed', botao.dataset.tab === aba);
  if (configurar) {
    $('campos-expediente').disabled = true;
    $('exp-aviso').textContent = 'Carregando expediente…';
    try {
      const exp = await api('/painel/expediente');
      if (consulta !== consultaAgenda) return;
      for (const campo of document.querySelectorAll('[name=dia]')) campo.checked = exp.dias.includes(Number(campo.value));
      $('abre').value = exp.inicio;
      $('fecha').value = exp.fim;
      $('exp-aviso').textContent = '';
      $('campos-expediente').disabled = false;
    } catch (erro) { if (consulta === consultaAgenda) $('exp-aviso').textContent = erro.message; }
    return;
  }
  if (configurarCidade) {
    $('cidade-prestador').value = cidadePrestadorAtual;
    $('cidade-aviso').textContent = '';
    return;
  }
  if (gerenciar) {
    try {
      const itens = await api('/painel/servicos');
      if (consulta !== consultaAgenda) return;
      const cards = itens.map(item => {
        const card = elemento('article', '', 'service-card');
        card.append(elemento('small', item.categoria), elemento('h3', item.titulo),
          elemento('p', item.descricao), detalhes({ preco: item.preco, minutos: item.duracao }),
          elemento('span', item.ativo ? 'Publicado' : 'Inativo', 'badge'));
        const acao = elemento('button', item.ativo ? 'Retirar do catálogo' : 'Publicar novamente',
          item.ativo ? 'danger service-toggle' : 'primary service-toggle');
        acao.type = 'button';
        acao.setAttribute('aria-label', `${item.ativo ? 'Retirar' : 'Publicar'} ${item.titulo}`);
        acao.onclick = async () => {
          if (item.ativo && !window.confirm(`Retirar "${item.titulo}" do catálogo?\n\nOs agendamentos já feitos serão preservados.`)) return;
          acao.disabled = true;
          try {
            await api('/servicos/' + item._id, 'PATCH', { ativo: !item.ativo });
            servicos = servicos.filter(servico => servico._id !== item._id);
            if (!item.ativo && cidadeSelecionada) await carregarServicos(cidadeSelecionada);
            $('servico-aviso').textContent = item.ativo
              ? 'Serviço retirado do catálogo. Seus agendamentos foram preservados.'
              : 'Serviço publicado novamente no catálogo.';
            await agenda();
          } catch (erro) {
            if (erro.status === 401) mostrarLogin(erro.message);
            else $('servico-aviso').textContent = erro.message;
            acao.disabled = false;
          }
        };
        card.append(acao);
        return card;
      });
      $('lista-servicos').replaceChildren(...cards);
      if (!cards.length) $('lista-servicos').append(elemento('p', 'Seu catálogo começa aqui. Publique seu primeiro serviço para receber agendamentos.', 'surface'));
    } catch (erro) {
      if (consulta !== consultaAgenda) return;
      if (erro.status === 401) mostrarLogin(erro.message);
      else $('servico-aviso').textContent = erro.message;
    }
    return;
  }
  const filtro = aba === 'hoje' ? 'data=' + hoje() : 'status=pendente';
  $('agenda-titulo').textContent = aba === 'hoje' ? 'Atendimentos de hoje' : 'Solicitações pendentes';
  if (cliente) $('agenda-titulo').textContent = 'Meus agendamentos';
  $('atendimentos').textContent = 'Carregando atendimentos…';
  let lista;
  try {
    lista = await api(cliente ? '/agendamentos/meus' : '/agendamentos?' + filtro);
  } catch (erro) {
    if (consulta !== consultaAgenda) return;
    if (erro.status === 401) mostrarLogin('Sua sessão terminou. Entre novamente.');
    else $('atendimentos').textContent = erro.message;
    return;
  }
  if (consulta !== consultaAgenda) return;
  for (const botao of $('abas').children) botao.setAttribute('aria-pressed', botao.dataset.tab === aba);
  $('atendimentos').replaceChildren();
  if (cliente && !lista.length) {
    $('atendimentos').append(estadoVazio('agenda', 'Você ainda não tem agendamentos',
      'Escolha um serviço para reservar seu primeiro horário.', 'Ver catálogo', () => { location.hash = ''; }));
    return;
  }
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
    card.append(elemento('small', new Date(p.inicio).toLocaleDateString('pt-BR', { timeZone: fuso })), elemento('span', p.status, 'badge ' + p.status), elemento('h2', formatarHora(p.inicio) + ' – ' + formatarHora(p.fim)),
      elemento('p', (p.servico?.titulo || 'Serviço') + ' · ' + (cliente ? p.prestador?.nome : p.nomeCliente)));
    if (!cliente && p.status === 'pendente') {
      const acoes = elemento('div', '', 'choices');
      for (const [rotulo, status] of [['Confirmar', 'Confirmado'], ['Cancelar', 'Cancelado']]) {
        const botao = elemento('button', rotulo, status === 'Cancelado' ? 'danger' : 'action');
        botao.onclick = async () => {
          try {
            await api('/agendamentos/' + p._id + '/status', 'PATCH', { status: status.toLowerCase() });
            if (consulta === consultaAgenda) await agenda();
          } catch (erro) {
            if (consulta !== consultaAgenda) return;
            if (erro.status === 401) mostrarLogin('Sua sessão terminou. Entre novamente.');
            else $('atendimentos').prepend(elemento('p', erro.message));
          }
        };
        acoes.append(botao);
      }
      card.append(acoes);
    }
    $('atendimentos').append(card);
  }
}

async function navegar() {
  const rota = ++navegacao;
  ++consultaAgenda;
  ++consultaHorarios;
  atual = servicos.find(s => location.hash === '#servico/' + s.id);
  const tela = atual ? 'reserva' : location.hash === '#sobre' ? 'sobre' : ['#agenda', '#cadastro'].includes(location.hash) ? 'agenda' : 'catalogo';
  for (const secao of document.querySelectorAll('main > section')) secao.hidden = secao.id !== tela;
  document.body.dataset.screen = tela;
  document.title = 'Pro Viewer · ' + (tela === 'catalogo' ? 'Catálogo' : $(tela).querySelector('h1').textContent);
  document.querySelector('.back').hidden = !atual;
  for (const link of document.querySelectorAll('[data-route]')) {
    if (link.dataset.route === tela) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (atual) {
    const dia = new Date(hoje() + 'T12:00:00Z');
    $('exp-resumo').textContent = '';
    $('pedido').reset();
    $('pedido').hidden = false;
    $('pagamento').hidden = true;
    $('pix-qrcode').hidden = false;
    $('pix-copia-cola').hidden = false;
    $('copiar-pix').hidden = false;
    $('aviso').textContent = '';
    $('data').min = hoje();
    $('data').value = dia.toISOString().slice(0, 10);
    inicio = null;
    $('resumo').replaceChildren(identidade(atual), elemento('h2', atual.titulo), elemento('p', atual.descricao, 'muted'), detalhes(atual));
    await carregarHorarios(true);
  } else if (tela === 'agenda') {
    mostrarLogin();
    if (location.hash === '#cadastro') {
      abrirCadastro();
      return;
    }
    try {
      const conta = await api('/auth/sessao');
      if (rota !== navegacao) return;
      $('autenticacao').hidden = true;
      perfilAtual = conta.perfil;
      cidadePrestadorAtual = conta.cidade || '';
      aba = perfilAtual === 'prestador' ? 'servicos' : 'hoje';
      $('abas').hidden = perfilAtual === 'cliente';
      $('profissional').textContent = conta.nome;
      $('painel').hidden = false;
      await agenda();
    } catch (erro) {
      if (rota === navegacao && erro.status !== 401) mostrarLogin(erro.message);
    }
  }
  else catalogo();
  window.scrollTo(0, 0);
}

const canal = typeof BroadcastChannel === 'function' ? new BroadcastChannel('servicoja-acesso') : null;
if (canal) canal.onmessage = () => { if (location.hash === '#agenda') navegar(); };
$('cad-perfil').onchange = () => {
  const perfil = $('cad-perfil').value;
  $('cad-titulo').textContent = 'Criar conta de ' + perfil;
  $('cad-taxa').hidden = perfil !== 'prestador';
  $('cad-cidade-grupo').hidden = perfil !== 'prestador';
  $('cad-cidade').required = perfil === 'prestador';
};
function abrirCadastro() {
  $('login').reset();
  $('autenticacao').hidden = true;
  $('cad-aviso').textContent = '';
  $('cad-perfil').onchange();
  $('cadastro').hidden = false;
  $('cad-nome').focus();
};
$('abrir-cadastro').onclick = () => { location.hash = 'cadastro'; };
$('voltar-login').onclick = () => { location.hash = 'agenda'; };
$('cadastro').onsubmit = async evento => {
  evento.preventDefault();
  const botao = evento.submitter;
  botao.disabled = true;
  if ($('cad-senha').value !== $('cad-confirmar').value) {
    $('cad-aviso').textContent = 'As senhas precisam ser iguais.';
    $('cad-confirmar').focus();
    botao.disabled = false;
    return;
  }
  const email = $('cad-email').value;
  try {
    const dados = { nome: $('cad-nome').value, perfil: $('cad-perfil').value, email, senha: $('cad-senha').value };
    if (dados.perfil === 'prestador') dados.cidade = $('cad-cidade').value;
    await api('/auth/cadastro', 'POST', dados);
    history.replaceState(null, '', '#agenda');
    mostrarLogin('Cadastro processado. Entre com seu e-mail e senha.');
    $('email').value = email;
    $('senha').focus();
  } catch (erro) {
    $('cad-aviso').textContent = erro.message;
  } finally { botao.disabled = false; }
};
$('login').onsubmit = async evento => {
  evento.preventDefault();
  const botao = evento.submitter;
  botao.disabled = true;
  $('login-aviso').textContent = 'Entrando…';
  try {
    await api('/auth/login', 'POST', { email: $('email').value, senha: $('senha').value });
    $('login').reset();
    canal?.postMessage('sessao');
    await navegar();
  } catch (erro) {
    $('senha').value = '';
    $('login-aviso').textContent = erro.message;
  } finally { botao.disabled = false; }
};
$('sair').onclick = async () => {
  try {
    await api('/auth/logout', 'POST', {});
    ++consultaAgenda;
    ++navegacao;
    mostrarLogin('Você saiu da conta.');
    canal?.postMessage('sessao');
  } catch (erro) { $('atendimentos').prepend(elemento('p', erro.message)); }
};
$('form-expediente').onsubmit = async evento => {
  evento.preventDefault();
  const dias = new FormData(evento.currentTarget).getAll('dia').map(Number);
  const consulta = consultaAgenda;
  $('campos-expediente').disabled = true;
  try {
    await api('/painel/expediente', 'PUT', { dias, inicio: $('abre').value, fim: $('fecha').value });
    if (consulta === consultaAgenda) $('exp-aviso').textContent = 'Expediente salvo.';
  } catch (erro) { if (consulta === consultaAgenda) $('exp-aviso').textContent = erro.message; }
  finally { if (consulta === consultaAgenda) $('campos-expediente').disabled = false; }
};
$('form-cidade').onsubmit = async evento => {
  evento.preventDefault();
  const botao = evento.submitter;
  botao.disabled = true;
  try {
    const resultado = await api('/painel/cidade', 'PUT', { cidade: $('cidade-prestador').value });
    cidadePrestadorAtual = resultado.cidade;
    $('cidade-aviso').textContent = 'Cidade salva.';
    cidades = await api('/servicos/cidades');
    const anterior = cidadeSelecionada;
    $('cidade-cliente').replaceChildren(elemento('option', 'Selecione sua cidade'));
    $('cidade-cliente').firstElementChild.value = '';
    for (const cidade of cidades) {
      const option = elemento('option', cidade);
      option.value = cidade;
      $('cidade-cliente').append(option);
    }
    if (cidades.includes(anterior)) $('cidade-cliente').value = anterior;
    else {
      cidadeSelecionada = '';
      localStorage.removeItem('cidadeCatalogo');
    }
  } catch (erro) { $('cidade-aviso').textContent = erro.message; }
  finally { botao.disabled = false; }
};
$('novo-servico').onclick = () => {
  $('form-servico').hidden = false;
  $('servico-aviso').textContent = '';
  $('titulo-servico').focus();
};
$('cancelar-servico').onclick = () => {
  $('form-servico').reset();
  $('form-servico').hidden = true;
  $('novo-servico').focus();
};
$('form-servico').onsubmit = async evento => {
  evento.preventDefault();
  const form = evento.currentTarget;
  const botao = evento.submitter;
  const rota = navegacao;
  const dados = Object.fromEntries(new FormData(form));
  dados.duracao = Number(dados.duracao);
  dados.preco = Number(dados.preco);
  botao.disabled = true;
  try {
    await api('/servicos', 'POST', dados);
    if (cidadeSelecionada) await carregarServicos(cidadeSelecionada);
    if (rota !== navegacao) return;
    form.reset();
    form.hidden = true;
    $('servico-aviso').textContent = 'Serviço publicado no catálogo.';
    await agenda();
  } catch (erro) {
    if (rota !== navegacao) return;
    if (erro.status === 401) mostrarLogin(erro.message);
    else $('servico-aviso').textContent = erro.message;
  } finally { botao.disabled = false; }
};
$('busca').oninput = catalogo;
$('cidade-cliente').onchange = () => {
  cidadeSelecionada = $('cidade-cliente').value;
  if (cidadeSelecionada) localStorage.setItem('cidadeCatalogo', cidadeSelecionada);
  else localStorage.removeItem('cidadeCatalogo');
  servicos = [];
  categoria = 'Todos';
  $('busca').value = '';
  if (cidadeSelecionada) carregarServicos(cidadeSelecionada);
  else {
    ++consultaCatalogo;
    catalogo();
  }
};
$('copiar-pix').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('pix-copia-cola').value);
    $('pix-aviso').textContent = 'Código Pix copiado.';
  } catch {
    $('pix-aviso').textContent = 'Não foi possível copiar. Selecione e copie o código manualmente.';
  }
};
$('data').onchange = carregarHorarios;
$('pedido').onsubmit = reservar;
for (const botao of $('abas').children) botao.onclick = () => { aba = botao.dataset.tab; agenda(); };
window.addEventListener('hashchange', navegar);
window.addEventListener('pageshow', evento => { if (evento.persisted) navegar(); });

async function iniciar() {
  if (['#agenda', '#cadastro'].includes(location.hash)) await navegar();
  try {
    cidades = await api('/servicos/cidades');
    $('cidade-cliente').replaceChildren(elemento('option', 'Selecione sua cidade'));
    $('cidade-cliente').firstElementChild.value = '';
    for (const cidade of cidades) {
      const option = elemento('option', cidade);
      option.value = cidade;
      $('cidade-cliente').append(option);
    }
    if (cidades.includes(cidadeSelecionada)) {
      $('cidade-cliente').value = cidadeSelecionada;
      await carregarServicos(cidadeSelecionada);
    } else cidadeSelecionada = '';
    if (!['#agenda', '#cadastro'].includes(location.hash)) await navegar();
  } catch {
    if (!['#agenda', '#cadastro'].includes(location.hash)) await navegar();
    $('contagem').textContent = 'Não foi possível carregar o catálogo.';
    $('cards').replaceChildren(estadoVazio('busca', 'Catálogo indisponível',
      'Abra o Pro Viewer pelo endereço do backend e tente novamente.', 'Tentar novamente', iniciar));
  }
}
iniciar();
$('ano-atual').textContent = new Date().getFullYear();
