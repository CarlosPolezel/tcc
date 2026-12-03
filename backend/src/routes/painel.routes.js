const { exigirPrestador } = require('../services/autenticacao');
const express = require('express');

const painelController = require(
  '../controllers/painel.controller'
);

const router = express.Router();

// GET /api/painel/servicos
// Filtros opcionais: ativo e prestadorId.
// Requer sessão do prestador.
router.get('/servicos', exigirPrestador, painelController.listarServicos);

const { expedienteDo } = require('../services/agenda.service');
const { Prestador } = require('../models');
const { falhar, texto } = require('../utils/validacoes');
router.get('/expediente', exigirPrestador, async (req, res) => res.json(await expedienteDo(req.prestadorId)));
router.put('/expediente', exigirPrestador, async (req, res) => {
  const { dias, inicio, fim } = req.body || {};
  const hora = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!Array.isArray(dias) || !dias.length || dias.length > 7 ||
      !dias.every(d => Number.isInteger(d) && d >= 0 && d <= 6) ||
      typeof inicio !== 'string' || typeof fim !== 'string' || !hora.test(inicio) || !hora.test(fim) || inicio >= fim) {
    falhar(400, 'Selecione dias de atendimento e informe um intervalo válido.');
  }
  const expediente = { dias: [...new Set(dias)].sort(), inicio, fim };
  await Prestador.updateOne({ _id: req.prestadorId }, { $set: { expediente } });
  res.json(expediente);
});
router.put('/cidade', exigirPrestador, async (req, res) => {
  const cidade = texto(req.body?.cidade, 'Cidade', 100);
  const resultado = await Prestador.updateOne({ _id: req.prestadorId }, { $set: { cidade } });
  if (!resultado.matchedCount) falhar(404, 'Prestador não encontrado.');
  res.json({ cidade });
});
module.exports = router;