const QRCode = require('qrcode');

function tlv(id, valor) {
  const tamanho = Buffer.byteLength(valor, 'utf8');
  if (tamanho > 99) throw new Error('Campo Pix excede o tamanho permitido.');
  return id + String(tamanho).padStart(2, '0') + valor;
}

function rotulo(valor, variavel, limite) {
  const resultado = valor.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 .-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!resultado || resultado.length > limite) {
    const erro = new Error(`${variavel} deve ter entre 1 e ${limite} caracteres válidos.`);
    erro.status = 503;
    erro.expor = true;
    throw erro;
  }
  return resultado;
}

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

function montarPayloadPix(valor, ambiente = process.env) {
  const chave = ambiente.PIX_KEY?.trim();
  if (!chave || Buffer.byteLength(chave, 'utf8') > 77 || /[^\x20-\x7E]/.test(chave)) {
    const erro = new Error('Configure uma chave Pix válida em PIX_KEY.');
    erro.status = 503;
    erro.expor = true;
    throw erro;
  }
  if (!Number.isFinite(valor) || valor <= 0 || valor > 999999999.99) {
    throw new TypeError('O valor do Pix deve ser maior que zero e válido.');
  }

  const nome = rotulo(ambiente.PIX_MERCHANT_NAME || '', 'PIX_MERCHANT_NAME', 25);
  const cidade = rotulo(ambiente.PIX_MERCHANT_CITY || '', 'PIX_MERCHANT_CITY', 15);
  const conta = tlv('00', 'BR.GOV.BCB.PIX') + tlv('01', chave);
  const dadosAdicionais = tlv('05', '***');
  const conteudo = tlv('00', '01') +
    tlv('01', '11') +
    tlv('26', conta) +
    tlv('52', '0000') +
    tlv('53', '986') +
    tlv('54', valor.toFixed(2)) +
    tlv('58', 'BR') +
    tlv('59', nome) +
    tlv('60', cidade) +
    tlv('62', dadosAdicionais) +
    '6304';
  return conteudo + crc16(conteudo);
}

async function gerarCobrancaPix(valor, ambiente = process.env) {
  const payload = montarPayloadPix(valor, ambiente);
  const qrcode = await QRCode.toDataURL(payload, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 256,
  });
  return { meio: 'pix', valor, payload, qrcode };
}

module.exports = { montarPayloadPix, gerarCobrancaPix };
