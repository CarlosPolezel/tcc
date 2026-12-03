const { Prestador, Servico } = require('../models');
const { texto, textoOpcional, validarId, falhar } = require('../utils/validacoes');
const { consultarDisponibilidade, expedienteDo } = require('../services/agenda.service');
const { gerarCobrancaPix } = require('../services/pix.service');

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
  const prestador = await Prestador.findById(req.prestadorId).select('cidade');
  if (!prestador?.cidade) falhar(400, 'Informe sua cidade antes de publicar serviços.');
  res.status(201).json(await Servico.create({ ...campos(dados, false), prestador: req.prestadorId }));
};
exports.listar = async (req, res) => {
  const filtro = { ativo: true };
  if (req.query.categoria !== undefined) filtro.categoria = texto(req.query.categoria, 'Categoria', 60);
  if (req.query.q !== undefined) filtro.titulo = new RegExp(RegExp.escape(texto(req.query.q, 'Busca', 100)), 'i');
  if (req.query.cidade !== undefined) {
    const cidade = texto(req.query.cidade, 'Cidade', 100);
    const prestadores = await Prestador.find({ cidade: new RegExp(`^${RegExp.escape(cidade)}$`, 'i') }).select('_id').lean();
    filtro.prestador = { $in: prestadores.map(prestador => prestador._id) };
  }
  res.json(await Servico.find(filtro).populate('prestador', 'nome descricao cidade').sort({ titulo: 1 }).limit(100));
};
exports.cidades = async (_req, res) => {
  const prestadores = await Servico.distinct('prestador', { ativo: true });
  const cidades = await Prestador.distinct('cidade', { _id: { $in: prestadores }, cidade: { $type: 'string', $ne: '' } });
  const unicas = new Map(cidades.filter(Boolean).map(cidade => [cidade.toLocaleLowerCase('pt-BR'), cidade]));
  res.json([...unicas.values()].sort((a, b) => a.localeCompare(b, 'pt-BR')));
};
async function ativo(id) {
  validarId(id);
  const servico = await Servico.findOne({ _id: id, ativo: true });
  if (!servico) falhar(404, 'Serviço não encontrado.');
  return servico;
}
exports.buscarPorId = async (req, res) => res.json(await (await ativo(req.params.id)).populate('prestador', 'nome descricao cidade'));
exports.disponibilidade = async (req, res) => {
  const servico = await ativo(req.params.id);
  const expediente = await expedienteDo(servico.prestador);
  let resultado = await consultarDisponibilidade(servico, req.query.data, expediente);
  if (req.query.proxima === '1' && !resultado.horarios.length) {
    const dia = new Date(resultado.data + 'T12:00:00Z');
    for (let i = 1; i <= 14; i++) {
      dia.setUTCDate(dia.getUTCDate() + 1);
      if (!expediente.dias.includes(dia.getUTCDay())) continue;
      const outra = await consultarDisponibilidade(servico, dia.toISOString().slice(0, 10), expediente);
      if (outra.horarios.length) { resultado = outra; break; }
    }
  }
  res.json({ ...resultado, expediente });
};
exports.atualizar = async (req, res) => {
  validarId(req.params.id);
  const servico = await Servico.findOneAndUpdate({ _id: req.params.id, prestador: req.prestadorId },
    { $set: campos(req.body || {}, true) }, { new: true, runValidators: true });
  if (!servico) falhar(404, 'Serviço não encontrado.');
  res.json({ mensagem: 'Serviço atualizado.', servico });
};
