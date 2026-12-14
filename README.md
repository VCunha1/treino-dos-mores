# TREINO DOS MORES

**JUNTOS NA ROTINA, MAIS FORTES NA EVOLUÇÃO.**

App web de treino para casais, pensado primeiro para o celular. Cada pessoa tem a
própria conta. O casal se vincula por convite, planeja os treinos, treina junto em
tempo real com registros independentes e acompanha a evolução de cada um. Há também
um AI Coach que só usa os dados que você autoriza e um Cycle Sync opcional e privado.

## Funcionalidades

| Módulo | Rota | Resumo |
|---|---|---|
| Autenticação | `/entrar`, `/cadastro`, `/recuperar-senha` | E-mail e senha (Supabase Auth), confirmação e recuperação por e-mail |
| Onboarding | `/boas-vindas` | Nível, objetivos, equipamentos, dias de treino, dados físicos opcionais |
| Casal | `/casal`, `/convite/[código]` | Convite por código ou link com validade, aceite, revogação, papéis admin/parceira(o), transferência de admin, desvínculo, permissões de compartilhamento |
| Início | `/inicio` | Treino de hoje, semana, sequência, atividade do par, convites para treinar juntos |
| Planejamento | `/planejamento`, `/planejamento/[id]` | Criar, editar, duplicar, arquivar e excluir. Divisões, séries, faixa de repetições, carga, descanso e técnicas. O admin gerencia os planos do par |
| Exercícios | `/exercicios` | Biblioteca do sistema e exercícios personalizados |
| Treino | `/treino`, `/treino/[id]` | Temporizadores de treino e descanso, autosave por série, recuperação após recarregar ou cair |
| Treinar juntos | `/juntos` | Sessão em tempo real (Supabase Realtime): convite e aceite, painel do par ao vivo, temporizador de descanso compartilhado, cargas independentes, reconexão sem duplicar, resumo conjunto |
| Histórico | `/historico` | Treinos concluídos e detalhes |
| Evolução | `/evolucao` | Gráficos por período (4 semanas a 12 meses) com comparação ao período anterior, calendário, recordes, progresso por exercício. Aba do casal sem comparar cargas absolutas |
| Metas | `/metas` | Metas individuais e do casal, com progresso automático |
| Refeições | `/refeicoes` | Foto do prato; a IA estima calorias e macros e faz um comentário bem-humorado. O par vê as refeições compartilhadas; cada uma pode ser "só eu" |
| AI Coach | `/coach` | Conversa com contexto escolhido por categoria. Sugestões mostram "de → para" e exigem aceitar, editar ou recusar |
| Cycle Sync | `/ciclo` | Registro manual de menstruação, sintomas e disposição. Calendário com estimativas, compartilhamento por categoria (tudo desligado por padrão), auditoria de consentimento, exclusão total |
| Notificações | `/notificacoes` | Caixa de entrada e preferências por tipo. Nunca contêm dados de saúde ou ciclo |
| Configurações | `/configuracoes` | Perfil, foto, preferências, privacidade, exclusão da conta |
| Privacidade | `/privacidade` | Página pública sobre o tratamento de dados (LGPD) |

Fora desta versão: integração automática com Flo, Apple Health ou Google Health
Connect. O Cycle Sync é só manual.

## Stack

- **Next.js 16** (App Router, Cache Components, Server Actions, `proxy.ts`), React 19, TypeScript strict
- **Tailwind CSS 4** + componentes no estilo shadcn/ui (Radix), ícones Lucide, Recharts, Sonner
- **Supabase**: Postgres, Auth, Realtime, Storage, RLS
- **Anthropic API** para o AI Coach, atrás da interface `AIProvider` (`lib/ai/provider.ts`), o que permite trocar de provedor
- **Vitest** (unidade e integração contra Supabase real), **Playwright** (E2E)

## Estrutura

```
app/                 rotas (App Router); (auth) e (app) são grupos de layout
components/          UI base, layout e gráficos
features/<módulo>/   componentes e server actions de cada módulo
services/            leituras no servidor (server-only)
lib/                 Supabase, env, IA, cálculos puros (stats, ciclo, treino)
supabase/migrations/ schema, RLS, triggers e funções (versionado)
tests/unit           funções puras e IA (sem rede)
tests/integration    RLS, isolamento, casal, sessões, realtime, metas, IA, ciclo
tests/e2e            fluxos completos no navegador
docs/                segurança, permissões e decisões
```

## Rodando localmente

Pré-requisitos: Node 20+ e Docker (para o Supabase local).

```bash
npm install
npx supabase start            # sobe Postgres, Auth, Realtime e Storage locais e aplica as migrations
cp .env.example .env.local    # preencha com os valores do `npx supabase status`
npm run dev                   # http://localhost:3000
```

No `.env.local` local:

- `NEXT_PUBLIC_SUPABASE_URL`: "API URL" do `supabase status`.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: "anon key".
- `SUPABASE_SERVICE_ROLE_KEY`: "service_role key". Só no servidor.
- `ANTHROPIC_API_KEY`: opcional. Sem ela o AI Coach e a análise das refeições mostram que não estão configurados.

Para regenerar os tipos do banco depois de mudar o schema: `npm run db:types`.

## Testes e verificações

```bash
npm run typecheck        # next typegen + tsc --noEmit
npm run lint
npm test                 # unidade
npm run build
```

Integração e E2E rodam contra o **Supabase local**. Crie um `.env.test.local`
(ignorado pelo git) com `TEST_SUPABASE_URL`, `TEST_SUPABASE_ANON_KEY` e
`TEST_SUPABASE_SERVICE_ROLE_KEY`, com os mesmos valores do `supabase status`, e rode:

```bash
set -a; . ./.env.test.local; set +a
npm run test:all                       # unidade + integração (cria e apaga usuários de teste)
npm run build && npm start &           # app em http://localhost:3000
npm run test:e2e                       # treino individual, juntos, AI Coach, Cycle Sync e Refeições
```

Os dados criados pelos testes usam nomes com o prefixo `[TESTE]` e são apagados no
final. Não rode os testes contra o banco de produção.

## Publicação

### 1. Supabase

1. Crie um projeto em [supabase.com](https://supabase.com) (região São Paulo, se quiser os dados no Brasil).
2. Aplique as migrations:
   ```bash
   npx supabase login
   npx supabase link --project-ref <ref-do-projeto>
   npx supabase db push
   ```
3. Em **Authentication › URL Configuration**:
   - **Site URL**: `https://<seu-domínio>`
   - **Redirect URLs**: `https://<seu-domínio>/auth/callback` e `https://<seu-domínio>/auth/confirm`
4. Em **Authentication › Emails**, configure um SMTP próprio. O SMTP padrão do Supabase tem limite baixo de envios.

### 2. Vercel

1. Importe o repositório do GitHub.
2. Em **Settings › Environment Variables**, defina:

   | Variável | Onde | Observação |
   |---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | todos os ambientes | Project Settings › API |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | todos | chave pública |
   | `SUPABASE_SERVICE_ROLE_KEY` | todos | **secreta**. Nunca com prefixo `NEXT_PUBLIC_` |
   | `NEXT_PUBLIC_SITE_URL` | todos | URL pública do app |
   | `AI_PROVIDER` | todos | `anthropic` |
   | `ANTHROPIC_API_KEY` | todos | **secreta**. Opcional: sem ela o AI Coach fica desativado com aviso |
   | `AI_MODEL` | opcional | padrão `claude-opus-5-5` |
   | `NEXT_PUBLIC_PRIVACY_CONTACT` | recomendado | contato do responsável pelos dados, exibido em `/privacidade` |

3. Faça o deploy.

## Segurança e privacidade

Resumo. Os detalhes e a matriz de permissões estão em [`docs/seguranca.md`](docs/seguranca.md).

- RLS em todas as tabelas, e a autorização acontece no banco, não na interface.
- O dono dos registros é definido pelo banco a partir da sessão.
- Casais são isolados entre si.
- O admin gerencia os planos do par, mas não acessa saúde, ciclo nem observações.
- O Cycle Sync é privado por padrão. O par vê só categorias autorizadas, a revogação é imediata e o consentimento é auditado.
- O AI Coach recebe só as categorias marcadas e não altera nada sem confirmação.
- Chaves secretas ficam só no servidor. `.env*` está no `.gitignore` (exceto `.env.example`).
