const path = require('node:path');
const express = require('express');
const routes = require('./routes');
const errorHandler = require('./middlewares/errorHandler');
const app = express();
const origem = new URL(process.env.APP_ORIGIN || 'http://127.0.0.1:' + (process.env.PORT || 3001));
if (process.env.NODE_ENV === 'production' && origem.protocol !== 'https:') {
  throw new Error('Configure APP_ORIGIN com o endereço HTTPS público.');
}
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'same-origin');
  res.set('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  next();
});
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  // Somente clientes da própria origem podem adicionar este cabeçalho no navegador.
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    if ((req.headers.origin && req.headers.origin !== origem.origin) || req.get('X-ServicoJa') !== '1') {
      return res.status(403).json({ erro: 'Origem ou cabeçalho da solicitação inválido.' });
    }
  }
  next();
}, express.json({ limit: '20kb' }), routes);
app.use(express.static(path.resolve(__dirname, '../../frontend')));
app.use((req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));
app.use(errorHandler);
module.exports = app;
