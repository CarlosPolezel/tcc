const assert = require('node:assert/strict');
const { test } = require('node:test');
const { gerarCobrancaPix, montarPayloadPix } = require('../src/services/pix.service');
const errorHandler = require('../src/middlewares/errorHandler');

const ambiente = {
  PIX_KEY: 'pagamentos@example.test',
  PIX_MERCHANT_NAME: 'José da Silva',
  PIX_MERCHANT_CITY: 'São Paulo',
};

function crc16(texto) {
  let crc = 0xffff;
  for (const byte of Buffer.from(texto, 'utf8')) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

test('gera payload Pix com valor, chave, rótulos compatíveis e CRC correto', () => {
  const payload = montarPayloadPix(12.5, ambiente);
  assert.ok(payload.includes('010211'));
  assert.match(payload, /540512\.50/);
  assert.ok(payload.includes('pagamentos@example.test'));
  assert.ok(payload.includes('JOSE DA SILVA'));
  assert.ok(payload.includes('SAO PAULO'));
  assert.equal(payload.slice(-4), crc16(payload.slice(0, -4)));
});

test('gera um QR Code local a partir do payload Pix', async () => {
  const pagamento = await gerarCobrancaPix(80, ambiente);
  assert.equal(pagamento.meio, 'pix');
  assert.equal(pagamento.valor, 80);
  assert.equal(pagamento.payload, montarPayloadPix(80, ambiente));
  assert.match(pagamento.qrcode, /^data:image\/png;base64,/);
});

test('rejeita configuração de chave Pix ausente ou incompleta', () => {
  assert.throws(() => montarPayloadPix(10, {}), { status: 503 });
  assert.throws(() => montarPayloadPix(10, { ...ambiente, PIX_MERCHANT_CITY: '' }), { status: 503 });
  assert.throws(() => montarPayloadPix(0, ambiente), TypeError);
});

test('expõe apenas mensagens explícitas de configuração do Pix', t => {
  t.mock.method(console, 'error', () => {});
  const erro = new Error('Configure uma chave Pix válida em PIX_KEY.');
  erro.status = 503;
  erro.expor = true;
  const resposta = {
    status(codigo) { this.codigo = codigo; return this; },
    json(dados) { this.dados = dados; return dados; },
  };
  errorHandler(erro, {}, resposta, () => {});
  assert.equal(resposta.codigo, 503);
  assert.equal(resposta.dados.erro, erro.message);
});
