const mongoose = require('mongoose');
require('dotenv').config();
const conectar = require('../src/config/database');
const { Prestador } = require('../src/models');
const { Conta, emailNormalizado, criarCredencial } = require('../src/services/autenticacao');
async function executar() {
  const [, , id, endereco] = process.argv;
  const email = emailNormalizado(endereco);
  if (!mongoose.isObjectIdOrHexString(id) || !email) throw new Error('Uso: npm run criar-acesso -- ID_DO_PRESTADOR EMAIL');
  await conectar();
  await Conta.init();
  const prestador = await Prestador.findById(id).select('nome');
  if (!prestador) throw new Error('Prestador não encontrado.');
  const { default: perguntarSenha } = await import('@inquirer/password');
  const senha = await perguntarSenha({ message: 'Senha para ' + prestador.nome + ' (15 a 128 caracteres):', mask: true });
  const credencial = await criarCredencial(senha);
  const confirmar = await perguntarSenha({ message: 'Confirme a senha:', mask: true });
  if (senha !== confirmar) throw new Error('As senhas são diferentes.');
  await Conta.create({ prestador: id, email, ...credencial });
  console.log('Acesso criado para ' + prestador.nome + '.');
}
executar().catch(erro => {
  console.error(erro.code === 11000 ? 'E-mail ou prestador já possui acesso.' : erro.message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
