# ServiçoJá

API de um protótipo de TCC para divulgação e agendamento de serviços locais. O repositório contém o backend em Node.js, Express e MongoDB com Mongoose.

- Cadastro de prestadores e serviços.
- Consulta de horários considerando a duração do atendimento e as reservas existentes.
- Registro e acompanhamento de agendamentos.
- Catálogo filtrado pela cidade escolhida pelo cliente.
- QR Code Pix e código copia e cola para o valor do serviço.

[Documentação do projeto e roteiro para a banca](docs/projeto.md)

## Executar localmente

Com Node.js 24 e o MongoDB local em execução, abra a pasta do repositório:

```powershell
cd backend
npm ci
Copy-Item .env.example .env
npm start
```

Antes de usar os pagamentos, configure no `backend/.env` a chave Pix que receberá os valores e os dados do titular:

```env
PIX_KEY=sua-chave-pix-real
PIX_MERCHANT_NAME=NOME DO TITULAR
PIX_MERCHANT_CITY=SAO PAULO
```

Use o nome e a cidade associados à conta Pix. O backend gera um QR Code BR Code com o valor do serviço e o cliente também pode copiar o código Pix. A chave é única para a instalação, então os pagamentos vão para o titular dessa chave; não há divisão entre prestadores, confirmação bancária automática nem conciliação de pagamentos. O agendamento continua pendente até o prestador confirmá-lo. Serviços com valor zero não exibem cobrança Pix.

No Linux ou macOS, use `cp .env.example .env` no lugar de `Copy-Item`. Para listar os serviços cadastrados, abra [a rota de serviços](http://127.0.0.1:3001/api/servicos) no navegador ou execute:

```bash
curl http://127.0.0.1:3001/api/servicos
```

## Entrar na agenda do prestador

Abra [o ServiçoJá](http://127.0.0.1:3001) pelo Express. O cliente pode consultar os serviços e solicitar horários. Em **Minha conta**, o e-mail e a senha dão acesso aos atendimentos do titular.

No catálogo, selecione sua cidade para ver apenas os serviços de prestadores que atendem nela. Em **Minha conta → Criar uma conta**, escolha **Cliente** para contratar serviços e acompanhar as reservas feitas após o login, ou **Prestador** para gerenciar a agenda; prestadores informam a cidade no cadastro e podem alterá-la em **Minha cidade**. O aviso de 2,5% aparece no cadastro do prestador. O QR Pix é uma instrução de pagamento, não uma confirmação de recebimento. Reservas feitas como visitante continuam disponíveis ao respectivo prestador. Para vincular acesso a um perfil existente, use o procedimento administrativo abaixo.

Para preparar a demonstração, abra outro terminal em `backend`. O primeiro comando carrega seis serviços fictícios, pode ser repetido e imprime o ID dos profissionais. O segundo vincula o e-mail a um prestador e pede a senha no terminal com entrada mascarada.

```bash
npm run demo
npm run criar-acesso -- ID_DO_PRESTADOR ana@example.test
```

Substitua `ID_DO_PRESTADOR` pelo ID exibido. Para um prestador existente, use diretamente o seu ID do MongoDB. O operador deve conferir a identidade do titular antes de vincular o endereço. A senha aceita de 8 a 128 caracteres, inclusive espaços. E-mails e prestadores já vinculados são recusados. As reservas antigas do MongoDB permanecem associadas ao prestador. As solicitações fictícias do esboço em localStorage não são importadas.

## Sessão e integração

A interface e a API usam a mesma origem. Para requisições que gravam dados, envie o cabeçalho `X-ServicoJa: 1`. O cookie de sessão é emitido por `POST /api/auth/login`, consultado por `GET /api/auth/sessao` e revogado por `POST /api/auth/logout`. Listagem de reservas, alterações de status, criação e edição de serviços e painel exigem sessão. O servidor restringe essas operações ao prestador autenticado.

Senhas usam scrypt com sal individual. O cookie é HttpOnly e SameSite=Strict. A sessão expira após 30 minutos de inatividade ou oito horas de duração. O login limita tentativas por conta e por IP no processo. A configuração padrão serve para uma instância local. Para uso em produção, configure HTTPS no proxy, `NODE_ENV=production` e `APP_ORIGIN` com a origem HTTPS exata. Isso ativa o cookie Secure com prefixo __Host-. Atrás de proxy, o limite por IP usa o endereço do par diretamente conectado. Para múltiplas instâncias, o limitador precisa de armazenamento compartilhado.

## Verificação

Na pasta `backend`, execute `npm test`. Para incluir o teste HTTP de login com MongoDB, configure `TEST_MONGO_URI` com a URI de uma instância de **teste**. O teste cria e remove um banco exclusivo. O GitHub Actions fornece essa instância.
