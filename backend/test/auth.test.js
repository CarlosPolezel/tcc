const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes, createHash } = require('node:crypto');
const mongoose = require('mongoose');
const app = require('../src/app');
const { Conta, Sessao, criarCredencial } = require('../src/services/autenticacao');
const { Prestador, Servico, Agendamento } = require('../src/models');

test('credenciais usam sal individual e aceitam frases longas', async () => {
  await assert.rejects(criarCredencial('curta'), { status: 400 });
  const senha = 'uma frase longa para o teste';
  const a = await criarCredencial(senha);
  const b = await criarCredencial(senha);
  assert.notEqual(a.sal, b.sal);
  assert.notEqual(a.verificador, b.verificador);
});

test('rotas privadas, login, isolamento, expiração e logout', { skip: !process.env.TEST_MONGO_URI }, async t => {
  // Banco exclusivo desta execução. Nenhum registro do banco da aplicação é usado.
  const configPixOriginal = {
    PIX_KEY: process.env.PIX_KEY,
    PIX_MERCHANT_NAME: process.env.PIX_MERCHANT_NAME,
    PIX_MERCHANT_CITY: process.env.PIX_MERCHANT_CITY,
  };
  process.env.PIX_KEY = 'teste@example.test';
  process.env.PIX_MERCHANT_NAME = 'PRO VIEWER';
  process.env.PIX_MERCHANT_CITY = 'SAO PAULO';
  t.after(() => {
    for (const [nome, valor] of Object.entries(configPixOriginal)) {
      if (valor === undefined) delete process.env[nome];
      else process.env[nome] = valor;
    }
  });
  await mongoose.connect(process.env.TEST_MONGO_URI, { dbName: 'sj_test_' + randomUUID().replaceAll('-', '') });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  function chamar(path, method = 'GET', body, cookie, extras = {}) {
    const headers = { 'Content-Type': 'application/json', 'X-ServicoJa': '1', ...extras };
    if (cookie) headers.Cookie = cookie;
    return fetch(base + path, { method, headers, body: JSON.stringify(body) });
  }
  const [ana, bia] = await Prestador.create([{ nome: 'Ana' }, { nome: 'Bia' }]);
  const senha = randomBytes(24).toString('hex');
  const acesso = { email: 'ana@example.test', senha };
  await Conta.create({ email: acesso.email, prestador: ana._id, ...await criarCredencial(senha) });
  const servico = await Servico.create({ titulo: 'Aula', categoria: 'Aulas', preco: 50, duracao: 30, prestador: bia._id });
  const reserva = await Agendamento.create({ servico: servico._id, prestador: bia._id, preco: 50,
    inicio: new Date(), fim: new Date(Date.now() + 1800000), nomeCliente: 'Exemplo', telefoneCliente: '0000' });

  assert.equal((await chamar('/agendamentos')).status, 401);
  assert.equal((await chamar('/painel/servicos')).status, 401);
  assert.equal((await chamar('/auth/login', 'POST', acesso, null, { 'X-ServicoJa': '' })).status, 403);
  assert.equal((await chamar('/auth/login', 'POST', acesso, null, { Origin: 'https://outra.example' })).status, 403);
  const novo = { nome: 'Ana', cidade: 'São Paulo', email: 'nova@example.test', senha };
  assert.equal((await chamar('/auth/cadastro', 'POST', { ...novo, cidade: '' })).status, 400);
  assert.equal((await chamar('/auth/cadastro', 'POST', { ...novo, senha: 'curta' })).status, 400);
  assert.equal((await chamar('/auth/cadastro', 'POST', novo)).status, 204);
  assert.equal((await chamar('/auth/cadastro', 'POST', { ...novo, email: novo.email.toUpperCase() })).status, 204);
  const registrada = await Conta.findOne({ email: novo.email });
  assert.notEqual(registrada.prestador.toString(), ana.id);
  assert.equal(await Prestador.countDocuments({ nome: 'Ana' }), 2);
  assert.equal((await chamar('/auth/login', 'POST', novo)).status, 204);
  const negada = await chamar('/auth/login', 'POST', { ...acesso, senha: 'incorreta' });
  const ausente = await chamar('/auth/login', 'POST', { ...acesso, email: 'ausente@example.test' });
  assert.equal(negada.status, 401);
  assert.equal(ausente.status, 401);
  assert.deepEqual(await negada.json(), await ausente.json());

  async function entrar(cookie) {
    const resposta = await chamar('/auth/login', 'POST', acesso, cookie);
    assert.equal(resposta.status, 204);
    const campo = resposta.headers.getSetCookie().at(-1);
    assert.match(campo, /HttpOnly/i);
    assert.match(campo, /SameSite=Strict/i);
    return campo.split(';')[0];
  }
  const cliente = { ...novo, email: 'cliente@example.test', perfil: 'cliente' };
  assert.equal((await chamar('/auth/cadastro', 'POST', { ...cliente, perfil: 'admin' })).status, 400);
  assert.equal((await chamar('/auth/cadastro', 'POST', cliente)).status, 204);
  const loginCliente = await chamar('/auth/login', 'POST', cliente);
  const cookieCliente = loginCliente.headers.getSetCookie().at(-1).split(';')[0];
  assert.equal((await (await chamar('/auth/sessao', 'GET', undefined, cookieCliente)).json()).perfil, 'cliente');
  assert.equal((await chamar('/painel/servicos', 'GET', undefined, cookieCliente)).status, 403);
  assert.equal(await Prestador.countDocuments({ nome: 'Ana' }), 2);
  const dia = new Date();
  dia.setUTCDate(dia.getUTCDate() + 3);
  while ([0, 6].includes(dia.getUTCDay())) dia.setUTCDate(dia.getUTCDate() + 1);
  const pedido = await chamar('/agendamentos', 'POST', { nomeCliente: 'Ana', telefoneCliente: '000',
    servicoId: servico.id, horario: '10:00', data: dia.toISOString().slice(0,10) }, cookieCliente);
  assert.equal(pedido.status, 201);
  const meus = await (await chamar('/agendamentos/meus', 'GET', undefined, cookieCliente)).json();
  assert.deepEqual(meus.map(p => p._id), [(await pedido.json()).agendamento._id]);
  const primeira = await entrar();
  const cookie = await entrar(primeira);
  assert.notEqual(cookie, primeira);
  assert.equal((await chamar('/auth/sessao', 'GET', undefined, primeira)).status, 401);
  assert.equal((await (await chamar('/auth/sessao', 'GET', undefined, cookie)).json()).nome, 'Ana');
  assert.deepEqual(await (await chamar('/agendamentos', 'GET', undefined, cookie)).json(), []);
  assert.equal((await chamar('/agendamentos?prestadorId=' + bia._id, 'GET', undefined, cookie)).status, 403);
  assert.equal((await chamar('/agendamentos/' + reserva._id + '/status', 'PATCH', {status:'confirmado'}, cookie)).status, 404);
  assert.equal((await chamar('/servicos/' + servico._id, 'PATCH', {ativo:false}, cookie)).status, 404);
  const dono = await chamar('/servicos', 'POST', {titulo:'Novo', categoria:'Aulas', duracao:30, preco:20}, cookie);
  assert.equal(dono.status, 201);
  const publicado = await dono.json();
  assert.equal(publicado.prestador, ana.id);
  assert.deepEqual(await (await chamar('/servicos/cidades')).json(), ['São Paulo']);
  const servicosDaCidade = await (await chamar('/servicos?cidade=s%C3%A3o%20paulo')).json();
  assert.deepEqual(servicosDaCidade.map(item => item._id), [publicado._id]);
  assert.deepEqual(await (await chamar('/servicos?cidade=Campinas')).json(), []);
  const atualizarCidade = await chamar('/painel/cidade', 'PUT', { cidade: 'Campinas' }, cookie);
  assert.equal(atualizarCidade.status, 200);
  assert.deepEqual(await (await chamar('/servicos/cidades')).json(), ['Campinas']);
  assert.deepEqual(await (await chamar('/servicos?cidade=São%20Paulo')).json(), []);
  const expediente = { dias: [1, 2, 3, 4, 5], inicio: '08:00', fim: '17:00' };
  assert.equal((await chamar('/painel/expediente', 'PUT', expediente, cookieCliente)).status, 403);
  assert.equal((await chamar('/painel/expediente', 'PUT', expediente, cookie)).status, 200);
  assert.deepEqual(await (await chamar('/painel/expediente', 'GET', undefined, cookie)).json(), expediente);
  const sabado = new Date(Date.now() + 7 * 86400000);
  while (sabado.getUTCDay() !== 6) sabado.setUTCDate(sabado.getUTCDate() + 1);
  const caminho = '/servicos/' + publicado._id + '/disponibilidade?data=' + sabado.toISOString().slice(0, 10);
  assert.deepEqual((await (await chamar(caminho)).json()).horarios, []);
  const livre = await (await chamar(caminho + '&proxima=1')).json();
  assert.equal(new Date(livre.data).getUTCDay(), 1);
  assert.equal(livre.horarios[0], '08:00');
  assert.equal(livre.horarios.at(-1), '16:30');
  assert.equal((await chamar('/agendamentos', 'POST', { servicoId: publicado._id,
    data: livre.data, horario: '17:00', nomeCliente: 'Teste', telefoneCliente: '000' })).status, 400);
  assert.equal((await chamar('/auth/logout', 'POST', {}, cookie)).status, 204);
  assert.equal((await chamar('/agendamentos', 'GET', undefined, cookie)).status, 401);
  for (const campo of ['expira', 'ativaAte']) {
    const ativa = await entrar();
    const id = createHash('sha256').update(ativa.split('=')[1]).digest('hex');
    await Sessao.updateOne({ _id: id }, { [campo]: new Date(0) });
    assert.equal((await chamar('/agendamentos', 'GET', undefined, ativa)).status, 401);
  }
  for (let n = 0; n < 8; n++) {
    assert.equal((await chamar('/auth/login', 'POST', { email: 'limite@example.test', senha: 'invalida' })).status, 401);
  }
  assert.equal((await chamar('/auth/login', 'POST', { email: 'limite@example.test', senha: 'invalida' })).status, 429);
});
