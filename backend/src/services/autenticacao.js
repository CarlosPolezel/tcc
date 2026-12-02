const { randomBytes, scrypt, timingSafeEqual, createHash } = require('node:crypto');
const { promisify } = require('node:util');
const { parse } = require('cookie');
const mongoose = require('mongoose');
const { Prestador } = require('../models');
const { falhar, texto } = require('../utils/validacoes');

const derivar = promisify(scrypt);
const parametros = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const absoluta = 8 * 60 * 60 * 1000;
const inatividade = 30 * 60 * 1000;
const producao = process.env.NODE_ENV === 'production';
const cookie = producao ? '__Host-sj-sessao' : 'sj-sessao';
const opcoes = { httpOnly: true, secure: producao, sameSite: 'strict', path: '/' };
const resumo = valor => createHash('sha256').update(valor).digest('hex');

const Conta = mongoose.model('Conta', new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  prestador: { type: mongoose.Schema.Types.ObjectId, ref: 'Prestador', required: true, unique: true },
  sal: { type: String, required: true },
  verificador: { type: String, required: true },
  nomeCadastro: String,
}));
const Sessao = mongoose.model('Sessao', new mongoose.Schema({
  _id: String,
  prestador: { type: mongoose.Schema.Types.ObjectId, ref: 'Prestador', required: true },
  expira: { type: Date, required: true, expires: 0 },
  ativaAte: { type: Date, required: true },
}));

function emailNormalizado(valor) {
  if (typeof valor !== 'string') return '';
  const email = valor.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}

async function criarCredencial(senha) {
  if (typeof senha !== 'string' || [...senha].length < 15 || [...senha].length > 128) {
    falhar(400, 'Use uma senha entre 15 e 128 caracteres.');
  }
  const sal = randomBytes(16).toString('hex');
  const hash = await derivar(senha, sal, 64, parametros);
  return { sal, verificador: hash.toString('hex') };
}

// O perfil pode ser reconstituído no próximo login se a gravação for interrompida.
async function garantirPerfil(conta) {
  if (conta.nomeCadastro) {
    await Prestador.updateOne({ _id: conta.prestador },
      { $setOnInsert: { nome: conta.nomeCadastro } }, { upsert: true });
  }
}

async function cadastrar(dados) {
  const nomeCadastro = texto(dados.nome, 'Nome', 100);
  const email = emailNormalizado(dados.email);
  if (!email) falhar(400, 'Informe um e-mail válido.');
  const credencial = await criarCredencial(dados.senha);
  await Conta.init();
  const conta = await Conta.create({ email, nomeCadastro, prestador: new mongoose.Types.ObjectId(), ...credencial });
  await garantirPerfil(conta);
}

async function autenticar(email, senha) {
  if (typeof senha !== 'string' || !senha.length || [...senha].length > 128) return null;
  const conta = await Conta.findOne({ email }).lean();
  // Mesmo custo de derivação quando o e-mail não está cadastrado.
  const hash = await derivar(senha, conta?.sal || '0'.repeat(32), 64, parametros);
  const esperado = conta ? Buffer.from(conta.verificador, 'hex') : Buffer.alloc(64);
  if (!timingSafeEqual(hash, esperado) || !conta) return null;
  await garantirPerfil(conta);
  return conta.prestador;
}

function idDaSessao(req) {
  const token = parse(req.headers.cookie || '')[cookie];
  return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token) ? resumo(token) : null;
}

async function encerrar(req, res) {
  const id = idDaSessao(req);
  if (id) await Sessao.deleteOne({ _id: id });
  res.clearCookie(cookie, opcoes);
}

async function iniciar(req, res, prestador) {
  await encerrar(req, res);
  const token = randomBytes(32).toString('hex');
  const agora = Date.now();
  await Sessao.create({ _id: resumo(token), prestador, expira: agora + absoluta, ativaAte: agora + inatividade });
  res.cookie(cookie, token, { ...opcoes, maxAge: absoluta });
}

async function exigirSessao(req, res, next) {
  const id = idDaSessao(req);
  const agora = new Date();
  const sessao = id && await Sessao.findOneAndUpdate(
    { _id: id, expira: { $gt: agora }, ativaAte: { $gt: agora } },
    { $max: { ativaAte: new Date(agora.getTime() + inatividade) } },
  ).lean();
  if (!sessao) falhar(401, 'Entre para acessar sua agenda.');
  req.prestadorId = sessao.prestador;
  next();
}

module.exports = { Conta, Sessao, cadastrar, emailNormalizado, criarCredencial, autenticar, iniciar, encerrar, exigirSessao };
