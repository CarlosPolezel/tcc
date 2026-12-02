const { Agendamento, Prestador } = require('../models');

const {
  falhar,
  validarData,
} = require('../utils/validacoes');

const padrao = { dias: [1, 2, 3, 4, 5], inicio: '08:00', fim: '18:00' };
async function expedienteDo(id) {
  const prestador = await Prestador.findById(id).select('expediente').lean();
  if (!prestador) falhar(404, 'Prestador não encontrado.');
  return prestador.expediente || padrao;
}
function minutos(hora) {
  return Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));
}
const INTERVALO = 30;
const DESLOCAMENTO_UTC = '-03:00';

// Bloqueio local, limitado a uma instância do servidor.
const filasPorPrestador = new Map();

function montarInicio(data, horario) {
  return new Date(
    `${data}T${horario}:00${DESLOCAMENTO_UTC}`
  );
}

function montarFim(inicio, duracao) {
  return new Date(
    inicio.getTime() + duracao * 60_000
  );
}

async function consultarDisponibilidade(servico, data, expediente = padrao) {
  const dataCalendario = validarData(data);

  const resposta = {
    servicoId: servico._id,
    data,
    deslocamentoUTC: DESLOCAMENTO_UTC,
    duracao: servico.duracao,
    intervaloSugestoes: INTERVALO,
    horarios: [],
  };

  if (!expediente.dias.includes(dataCalendario.getUTCDay())) {
    return resposta;
  }

  const inicioExpediente = montarInicio(data, expediente.inicio);
  const fimExpediente = montarInicio(data, expediente.fim);
  const agora = new Date();

  if (fimExpediente <= agora) {
    return resposta;
  }

  const ocupados = await Agendamento.find({
    prestador: servico.prestador,
    status: {
      $in: ['pendente', 'confirmado'],
    },
    inicio: {
      $lt: fimExpediente,
    },
    fim: {
      $gt: inicioExpediente,
    },
  })
    .select('inicio fim -_id')
    .lean();

  const abertura = minutos(expediente.inicio);
  const fechamento = minutos(expediente.fim);
  for (
    let minutos = abertura;
    minutos + servico.duracao <= fechamento;
    minutos += INTERVALO
  ) {
    const hora = String(
      Math.floor(minutos / 60)
    ).padStart(2, '0');

    const minuto = String(
      minutos % 60
    ).padStart(2, '0');

    const horario = `${hora}:${minuto}`;
    const inicio = montarInicio(data, horario);
    const fim = montarFim(inicio, servico.duracao);

    if (inicio <= agora) {
      continue;
    }

    const possuiConflito = ocupados.some((agendamento) => {
      return (
        inicio < agendamento.fim &&
        fim > agendamento.inicio
      );
    });

    if (!possuiConflito) {
      resposta.horarios.push(horario);
    }
  }

  return resposta;
}

async function criarReserva({
  cliente,
  expediente = padrao,
  servico,
  nomeCliente,
  telefoneCliente,
  data,
  horario,
  observacoes,
}) {
  const dataCalendario = validarData(data);

  if (
    typeof horario !== 'string' ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(horario)
  ) {
    falhar(400, 'Informe o horario no formato HH:MM.');
  }

  const inicio = montarInicio(data, horario);

  if (
    Number.isNaN(inicio.getTime()) ||
    inicio <= new Date()
  ) {
    falhar(400, 'Escolha uma data e um horario futuros.');
  }

  const [hora, minuto] = horario.split(':').map(Number);
  const minutosInicio = hora * 60 + minuto;

  if (
    !expediente.dias.includes(dataCalendario.getUTCDay()) ||
    minutosInicio < minutos(expediente.inicio) ||
    minutosInicio + servico.duracao > minutos(expediente.fim)
  ) {
    falhar(
      400,
      'O horário está fora do expediente deste prestador.'
    );
  }

  const chave = String(servico.prestador);

  const anterior = filasPorPrestador.get(chave);
  const vez = Promise.withResolvers();
  filasPorPrestador.set(chave, vez.promise);
  try {
    await anterior;
    if (inicio <= new Date()) {
      falhar(400, 'Escolha uma data e um horario futuros.');
    }
    const fim = montarFim(inicio, servico.duracao);

    const conflito = await Agendamento.exists({
      prestador: servico.prestador,
      status: {
        $in: ['pendente', 'confirmado'],
      },
      inicio: {
        $lt: fim,
      },
      fim: {
        $gt: inicio,
      },
    });

    if (conflito) {
      falhar(
        409,
        'O prestador ja possui atendimento nesse horario.'
      );
    }

    const agendamento = await Agendamento.create({
      cliente,
      servico: servico._id,
      prestador: servico.prestador,
      nomeCliente,
      telefoneCliente,
      inicio,
      fim,
      preco: servico.preco,
      observacoes,
    });

    return agendamento;
  } finally {
    vez.resolve();
    if (filasPorPrestador.get(chave) === vez.promise) {
      filasPorPrestador.delete(chave);
    }
  }
}

module.exports = {
  expedienteDo,
  consultarDisponibilidade,
  criarReserva,
};