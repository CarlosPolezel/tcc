const assert = require('node:assert/strict');
const { test } = require('node:test');

const { Prestador, Servico } = require('../src/models');
const { atualizar, listar, criar } = require('../src/controllers/servico.controller');

test('retira um serviço somente quando pertence ao prestador autenticado', async (t) => {
  const requisicao = {
    prestadorId: '507f1f77bcf86cd799439012',
    params: { id: '507f1f77bcf86cd799439011' },
    body: { ativo: false },
  };
  let respostaValor;
  const resposta = {
    json: valor => { respostaValor = valor; return valor; },
  };
  const atualizado = { _id: requisicao.params.id, ativo: false };

  t.mock.method(Servico, 'findOneAndUpdate', async (filtro, atualizacao) => {
    assert.equal(String(filtro._id), requisicao.params.id);
    assert.equal(String(filtro.prestador), requisicao.prestadorId);
    assert.equal(atualizacao.$set.ativo, false);
    return atualizado;
  });

  await atualizar(requisicao, resposta);
  assert.deepEqual(respostaValor, {
    mensagem: 'Serviço atualizado.',
    servico: atualizado,
  });
});

test('rejeita uma alteração de ativo que não seja booleana', async () => {
  await assert.rejects(
    atualizar({
      prestadorId: '507f1f77bcf86cd799439012',
      params: { id: '507f1f77bcf86cd799439011' },
      body: { ativo: 'false' },
    }, {}),
    { status: 400 },
  );
});

test('filtra serviços pela cidade escolhida sem diferenciar maiúsculas', async (t) => {
  const prestadorId = '507f1f77bcf86cd799439012';
  t.mock.method(Prestador, 'find', filtro => {
    assert.ok(filtro.cidade instanceof RegExp);
    assert.ok(filtro.cidade.test('são paulo'));
    return { select: () => ({ lean: async () => [{ _id: prestadorId }] }) };
  });
  let filtroServico;
  t.mock.method(Servico, 'find', filtro => {
    filtroServico = filtro;
    return { populate: () => ({ sort: () => ({ limit: async () => [] }) }) };
  });

  await listar({ query: { cidade: 'São Paulo' } }, { json: valor => valor });
  assert.deepEqual(filtroServico, { ativo: true, prestador: { $in: [prestadorId] } });
});

test('exige cidade antes de publicar um serviço', async (t) => {
  t.mock.method(Prestador, 'findById', () => ({ select: async () => ({ cidade: '' }) }));
  const gravar = t.mock.method(Servico, 'create', async dados => dados);

  await assert.rejects(criar({
    prestadorId: '507f1f77bcf86cd799439012',
    body: { titulo: 'Aula', categoria: 'Aulas', preco: 20, duracao: 30 },
  }, {}), { status: 400 });
  assert.equal(gravar.mock.callCount(), 0);
});
