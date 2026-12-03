const express = require('express');
const { rateLimit } = require('express-rate-limit');
const auth = require('../services/autenticacao');
const { Prestador } = require('../models');
const { falhar } = require('../utils/validacoes');
const router = express.Router();

const limite = {
  windowMs: 15 * 60 * 1000,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { erro: 'Muitas tentativas. Tente novamente em 15 minutos.' },
};
const porOrigem = rateLimit({ ...limite, limit: 50 });
const porConta = rateLimit({ ...limite, limit: 8, skipSuccessfulRequests: true,
  keyGenerator: req => auth.emailNormalizado(req.body?.email) || 'email-invalido' });

router.post('/cadastro', rateLimit({ ...limite, limit: 10 }), async (req, res) => {
  try {
    await auth.cadastrar(req.body || {});
  } catch (erro) {
    if (erro.code !== 11000 || !erro.keyPattern?.email) throw erro;
  }
  res.sendStatus(204);
});
router.post('/login', porOrigem, porConta, async (req, res) => {
  const identidade = await auth.autenticar(auth.emailNormalizado(req.body?.email), req.body?.senha);
  if (!identidade) falhar(401, 'E-mail ou senha inválidos.');
  await auth.iniciar(req, res, identidade);
  res.sendStatus(204);
});
router.get('/sessao', auth.identificar, auth.exigirConta, async (req, res) => {
  if (req.clienteId) {
    const conta = await auth.Conta.findById(req.clienteId).select('nomeCadastro');
    if (!conta) falhar(401, 'Entre novamente.');
    return res.json({ _id: conta._id, nome: conta.nomeCadastro, perfil: 'cliente' });
  }
  const prestador = await Prestador.findById(req.prestadorId).select('nome cidade').lean();
  if (!prestador) falhar(401, 'Entre novamente.');
  res.json({ ...prestador, perfil: 'prestador' });
});
router.post('/logout', async (req, res) => {
  await auth.encerrar(req, res);
  res.sendStatus(204);
});
module.exports = router;
