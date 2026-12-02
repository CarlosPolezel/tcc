const { Servico } = require('../models');
const { texto, textoOpcional, validarId, falhar } = require('../utils/validacoes');
const { consultarDisponibilidade } = require('../services/agenda.service');

function campos(dados, editar) {
  const resultado = {};
  for (const [campo, valor] of Object.entries(dados)) {
    switch (campo) {
      case 'titulo': resultado.titulo = texto(valor, 'Título', 100); break;
      case 'categoria': resultado.categoria = texto(valor, 'Categoria', 60); break;
      case 'descricao': resultado.descricao = textoOpcional(valor, 'Descrição', 1000); break;
      case 'preco':
        if (!Number.isFinite(valor) || valor < 0) falhar(400, 'Preço inválido.');
        resultado.preco = valor; break;
      case 'duracao':
        if (!Number.isInteger(valor) || valor < 15 || valor > 480) falhar(400, 'Duração inválida.');
        resultado.duracao = valor; break;
      case 'ativo':
        if (!editar || typeof valor !== 'boolean') falhar(400, 'Estado inválido.');
        resultado.ativo = valor; break;
      default: falhar(400, 'Campo de serviço inválido.');
    }
  }
  if (!Object.keys(resultado).length) falhar(400, 'Informe os campos do serviço.');
  return resultado;
}
exports.criar = async (req, res) => {
  const { prestadorId, ...dados } = req.body || {};
  if (prestadorId !== undefined && prestadorId !== String(req.prestadorId)) falhar(403, 'Prestador inválido.');
  res.status(201).json(await Servico.create({ ...campos(dados, false), prestador: req.prestadorId }));
};
exports.listar = async (req, res) => {
  const filtro = { ativo: true };
  if (req.query.categoria !== undefined) filtro.categoria = texto(req.query.categoria, 'Categoria', 60);
  if (req.query.q !== undefined) filtro.titulo = new RegExp(RegExp.escape(texto(req.query.q, 'Busca', 100)), 'i');
  res.json(await Servico.find(filtro).populate('prestador', 'nome descricao').sort({ titulo: 1 }).limit(100));
};
async function ativo(id) {
  validarId(id);
  const servico = await Servico.findOne({ _id: id, ativo: true });
  if (!servico) falhar(404, 'Serviço não encontrado.');
  return servico;
}
exports.buscarPorId = async (req, res) => res.json(await (await ativo(req.params.id)).populate('prestador', 'nome descricao'));
exports.disponibilidade = async (req, res) => res.json(await consultarDisponibilidade(await ativo(req.params.id), req.query.data));
exports.atualizar = async (req, res) => {
  validarId(req.params.id);
  const servico = await Servico.findOneAndUpdate({ _id: req.params.id, prestador: req.prestadorId },
    { $set: campos(req.body || {}, true) }, { new: true, runValidators: true });
  if (!servico) falhar(404, 'Serviço não encontrado.');
  res.json({ mensagem: 'Serviço atualizado.', servico });
};
