const mongoose = require('mongoose');
const { createHash } = require('node:crypto');
require('dotenv').config();
const conectar = require('../src/config/database');
const { Prestador, Servico } = require('../src/models');
const servicos = [
  { id: 'corte', titulo: 'Corte de cabelo', profissional: 'Ana Lima', categoria: 'Beleza', preco: 40, minutos: 30,
    descricao: 'Corte na tesoura ou na máquina, com acabamento e finalização.' },
  { id: 'informatica', titulo: 'Aula de informática', profissional: 'Pedro Alves', categoria: 'Aulas', preco: 55, minutos: 60,
    descricao: 'Prática individual de e-mail, arquivos e ferramentas do computador.' },
  { id: 'montagem', titulo: 'Montagem de móveis', profissional: 'Rui Santos', categoria: 'Casa', preco: 90, minutos: 90,
    descricao: 'Montagem e ajuste de uma peça de mobiliário de pequeno porte.' },
  { id: 'penteado', titulo: 'Penteado', profissional: 'Ana Lima', categoria: 'Beleza', preco: 85, minutos: 60,
    descricao: 'Preparação e fixação de um penteado para festas e eventos.' },
  { id: 'matematica', titulo: 'Reforço de matemática', profissional: 'Luiza Costa', categoria: 'Aulas', preco: 60, minutos: 60,
    descricao: 'Aula individual com revisão do conteúdo e resolução de exercícios.' },
  { id: 'prateleira', titulo: 'Instalação de prateleira', profissional: 'Rui Santos', categoria: 'Casa', preco: 65, minutos: 45,
    descricao: 'Medição, nivelamento e fixação de uma prateleira na parede.' }
];

// Identificadores estáveis tornam a carga repetível e independente de nomes preexistentes.
function idDemo(chave) {
  return createHash('sha256').update('servicoja-demo/' + chave).digest('hex').slice(0, 24);
}
async function carregar() {
  await conectar();
  for (const nome of new Set(servicos.map(s => s.profissional))) {
    const id = idDemo(nome);
    await Prestador.updateOne({ _id: id }, { $setOnInsert: { nome } }, { upsert: true });
    console.log(nome + ' — ' + id);
  }
  for (const s of servicos) {
    const { id, profissional, minutos, ...campos } = s;
    await Servico.updateOne({ _id: idDemo(id) }, { $setOnInsert: {
      ...campos, prestador: idDemo(profissional), duracao: minutos, ativo: true,
    } }, { upsert: true });
  }
}
carregar().catch(() => { console.error('Falha ao carregar a demonstração.'); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
