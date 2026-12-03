const { exigirPrestador } = require('../services/autenticacao');
const express = require('express');

const servicoController = require(
  '../controllers/servico.controller'
);

const router = express.Router();

// GET /api/servicos
router.get('/', servicoController.listar);
router.get('/cidades', servicoController.cidades);

// POST /api/servicos
router.post('/', exigirPrestador, servicoController.criar);

// GET /api/servicos/:id/disponibilidade?data=AAAA-MM-DD
router.get(
  '/:id/disponibilidade',
  servicoController.disponibilidade
);

// GET /api/servicos/:id
router.get('/:id', servicoController.buscarPorId);

// PATCH /api/servicos/:id
router.patch('/:id', exigirPrestador, servicoController.atualizar);

module.exports = router;