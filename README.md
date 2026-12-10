# Carwash Web — Sistema de Agendamento para Lava-Rápido

Aplicação web desenvolvida em **Next.js** para gerenciamento completo de agendamentos de estética automotiva e lava-rápido, com área pública para consulta de serviços, painel do cliente e painel administrativo operacional.

---

## Como Executar Localmente

### Pré-requisitos

- **Node.js** 20 ou superior
- **npm**, **yarn**, **pnpm** ou **bun**
- Backend da API do Lava-Rápido em execução

### Passo 1: Clonar o repositório

`git clone https://github.com/tobiasramos/carwash-web.git`
`cd carwash-web`

### Passo 2: Instalar as dependências

`npm install`

### Passo 3: Configurar variáveis de ambiente

Crie um arquivo `.env.local` na raiz do projeto com a URL do backend:
`NEXT_PUBLIC_API_URL=http://localhost:3333`

_(Ajuste a porta ou URL conforme o endereço da sua API.)_

### Passo 4: Rodar o projeto

`npm run dev`

Acesse no navegador: `http://localhost:3000`

---

## Funcionalidades

### Área Pública e Autenticação

- **Catálogo de Serviços:** visualização dos serviços disponíveis organizados por porte de veículo (`Hatch`, `Sedan`, `SUV/Caminhonete`, `Moto Baixa Cilindrada`, `Moto Alta Cilindrada` e `Pesado`).
- **Autenticação e Sessão:** cadastro e login de usuários (`CLIENT` e `ADMIN`), exibição do perfil ativo na barra de navegação, sincronização entre abas/componentes e limpeza completa das credenciais ao sair (`logout`).
- **Proteção de Rotas:** redirecionamento automático para `/login` quando não autenticado e separação de acesso entre perfis (`CLIENT` → `/dashboard` e `ADMIN` → `/admin`).

### Área do Cliente (`/dashboard`)

- **Gestão de Veículos:** cadastro de múltiplos veículos com placa, marca, modelo, cor e porte (com exemplos dinâmicos por categoria), filtrando automaticamente os serviços compatíveis.
- **Agendamento Inteligente:**
  - Funcionamento de **segunda a sábado**, das **08:00 às 17:00**.
  - Bloqueio de datas/horários passados e limite de agendamento de até **7 dias à frente**.
  - Validação automática de conflitos de horário (`date`/`endTime`) e verificação da duração total do serviço antes do horário de fechamento.
  - Aviso explícito no formulário, na confirmação e no histórico sobre a política de chegada com **10 minutos de antecedência**.
- **Histórico e Cancelamento:** filtro por status (`Todos`, `Pendentes`, `Confirmados`, `Em lavagem`, `Concluídos`, `Cancelados`), exibição do horário limite de chegada (`HH:mm`) e cancelamento com confirmação.

### Painel Administrativo (`/admin`)

- **Controle Operacional da Agenda:** listagem geral de agendamentos com filtros por status e contagem em tempo real.
- **Regra de Tolerância de Chegada (10 minutos):** ao confirmar a chegada de um agendamento (`PENDING` → `CONFIRMED`), o sistema valida se o veículo foi entregue com pelo menos **10 minutos de antecedência**; caso contrário, o agendamento é cancelado automaticamente com alerta ao operador.
- **Fluxo de Atendimento:** atualização de status (`Pendente` → `Confirmado` → `Em lavagem` → `Concluído` / `Cancelado`).
- **Catálogo de Serviços:** cadastro e exclusão de serviços por porte, duração e valor.

---

## Regras de Negócio

| Regra                        | Definição                                                                                                                                                        |
| :--------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dias de funcionamento**    | Segunda-feira a Sábado (fechado aos domingos)                                                                                                                    |
| **Horário de atendimento**   | 08:00 às 17:00 (respeitando a duração total do serviço)                                                                                                          |
| **Janela de agendamento**    | A partir do horário atual até no máximo **7 dias** à frente                                                                                                      |
| **Tolerância de chegada**    | O cliente deve chegar com pelo menos **10 minutos de antecedência** para confirmar o agendamento; atrasos acima desse limite resultam em cancelamento automático |
| **Compatibilidade de porte** | Os serviços exibidos no agendamento são filtrados conforme o porte do veículo selecionado                                                                        |

---

## Como Usar (Fluxo do Sistema)

### 1. Como Cliente

1. **Crie uma conta ou faça login:** acesse `/register` para criar seu cadastro ou `/login` para entrar na plataforma.
2. **Cadastre seu veículo:** em `/dashboard`, informe placa, porte, marca, modelo e cor do veículo.
3. **Solicite o agendamento:** escolha o veículo, selecione um serviço compatível com o porte, defina a data e o horário desejado (segunda a sábado, das 08:00 às 17:00, em até 7 dias) e confirme a solicitação.
4. **Compareça no horário limite:** chegue ao lava-rápido com pelo menos **10 minutos de antecedência** (conforme o horário exibido no seu histórico) para que o agendamento seja confirmado.

### 2. Como Administrador

1. **Acesse o painel operacional:** faça login com uma conta de perfil `ADMIN` para ser direcionado a `/admin`.
2. **Cadastre os serviços:** na seção **Novo Serviço**, defina nome, descrição, preço, duração em minutos e porte do veículo atendido.
3. **Gerencie a chegada e o atendimento:** na **Agenda Geral**, filtre os agendamentos por status e atualize o andamento:
   - Ao alterar de **Pendente** para **Confirmado**, o sistema verifica automaticamente se faltam pelo menos 10 minutos para o horário agendado (cancelando caso esteja fora do prazo).
   - Siga o fluxo **Confirmado** → **Em lavagem** → **Concluído** conforme o serviço é executado.

---

## Tecnologias Utilizadas

- **Framework:** [Next.js](https://nextjs.org/) (App Router)
- **Linguagem:** TypeScript
- **Estilização:** Tailwind CSS
- **Comunicação HTTP:** Fetch API encapsulada (`src/lib/api.ts`) com autenticação via Bearer Token
- **Inteligência Artificial:** IA Gemini (apoio na estruturação, documentação e recursos inteligentes da aplicação)

---

## Endpoints Consumidos da API

| Método   | Rota                       | Descrição                                                                    | Acesso                |
| :------- | :------------------------- | :--------------------------------------------------------------------------- | :-------------------- |
| `POST`   | `/auth/register`           | Cadastro de novo usuário                                                     | Público               |
| `POST`   | `/auth/login`              | Autenticação e retorno de token/perfil                                       | Público               |
| `GET`    | `/services`                | Listagem de serviços cadastrados                                             | Público / Autenticado |
| `POST`   | `/services`                | Cadastro de novo serviço                                                     | Admin                 |
| `DELETE` | `/services/:id`            | Exclusão de serviço                                                          | Admin                 |
| `GET`    | `/vehicles`                | Listagem dos veículos do usuário                                             | Cliente               |
| `POST`   | `/vehicles`                | Cadastro de novo veículo                                                     | Cliente               |
| `GET`    | `/appointments`            | Listagem de agendamentos (do cliente ou geral)                               | Cliente / Admin       |
| `POST`   | `/appointments`            | Criação de novo agendamento                                                  | Cliente               |
| `PATCH`  | `/appointments/:id/status` | Atualização de status (`CONFIRMED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`) | Cliente / Admin       |

---

## Estrutura do Projeto

- `public/` — Arquivos estáticos
- `src/app/admin/` — Painel administrativo (`/admin`)
- `src/app/dashboard/` — Área do cliente (`/dashboard`)
- `src/app/login/` — Tela de login (`/login`)
- `src/app/register/` — Tela de cadastro (`/register`)
- `src/app/favicon.ico` — Ícone da aplicação
- `src/app/globals.css` — Estilos globais (Tailwind CSS)
- `src/app/layout.tsx` — Layout raiz da aplicação
- `src/app/page.tsx` — Página inicial e vitrine de serviços
- `src/components/Navbar/` — Barra de navegação e controle de sessão
- `src/components/ServicesCatalog/` — Catálogo público de serviços
- `src/lib/api.ts` — Cliente HTTP e gerenciamento de token
- `src/lib/vehicleTypes.ts` — Mapeamento e formatação dos portes de veículos
- `.env.local` — Variáveis de ambiente (não versionado)
- `.gitignore` — Arquivos ignorados pelo Git
- `AGENTS.md` — Diretrizes técnicas e de arquitetura do projeto
- `eslint.config.mjs` — Configuração do ESLint
- `next.config.ts` — Configuração do Next.js
- `package.json` — Dependências e scripts
- `README.md` — Documentação do projeto
- `tsconfig.json` — Configuração do TypeScript

---

## Scripts Disponíveis

| Comando         | Descrição                                            |
| :-------------- | :--------------------------------------------------- |
| `npm run dev`   | Inicia o servidor em modo de desenvolvimento         |
| `npm run build` | Gera a versão otimizada de produção                  |
| `npm run start` | Inicia o servidor em modo de produção (após o build) |
| `npm run lint`  | Executa a verificação de código com ESLint           |
