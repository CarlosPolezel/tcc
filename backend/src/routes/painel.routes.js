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

module.exports = router;