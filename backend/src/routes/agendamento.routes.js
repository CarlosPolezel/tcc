const { identificar, exigirConta, exigirPrestador } = require('../services/autenticacao');
const express = require('express');

const agendamentoController = require(
  '../controllers/agendamento.controller'
);

const router = express.Router();

// GET /api/agendamentos
// Filtros opcionais: status, data e prestadorId.
router.get('/', exigirPrestador, agendamentoController.listar);

// POST /api/agendamentos
router.post('/', identificar, agendamentoController.criar);
router.get('/meus', identificar, exigirConta, agendamentoController.meus);

// PATCH /api/agendamentos/:id/status
router.patch(
  '/:id/status', exigirPrestador,
  agendamentoController.atualizarStatus
);

module.exports = router;