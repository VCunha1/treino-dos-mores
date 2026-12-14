# Segurança, permissões e RLS

O princípio: **a interface nunca é a barreira de segurança.** Esconder um botão só
melhora a experiência. Toda autorização é verificada no banco (Row Level Security,
triggers e funções `security definer`) e, quando há lógica de servidor, também
nas server actions.

## Camadas

| Camada | O que garante |
|---|---|
| Postgres + RLS (`supabase/migrations`) | Quem lê e escreve cada linha. RLS ligada em **todas** as tabelas de `public`. |
| Triggers de guarda | Dono e casal definidos pelo banco a partir de `auth.uid()`, campos imutáveis e consistência entre tabelas. O cliente nunca escolhe o `user_id`/`owner_id` de outra pessoa. |
| Funções `security definer` | Leituras filtradas (ex.: `get_partner_cycle_view`) e operações compostas (`accept_couple_invitation`, `decide_ai_suggestion`), com `search_path = ''`. |
| Server actions (`features/*/actions.ts`) | Validação com zod, limites (ex.: 30 mensagens/hora no AI Coach) e mensagens de erro amigáveis. |
| `proxy.ts` | Renova a sessão e redireciona quem não está autenticado. **Não** é usado como autorização. |
| Privilégios de funções (migration 09) | Visitantes sem login não executam nenhuma função do banco; usuários logados só as RPCs necessárias. |

## Chaves

- `NEXT_PUBLIC_SUPABASE_ANON_KEY` é pública por definição. A proteção é a RLS.
- `SUPABASE_SERVICE_ROLE_KEY` e `ANTHROPIC_API_KEY` só existem no servidor
  (`lib/env.server.ts` importa `server-only`). A service role é usada em dois
  pontos, ambos depois de verificar o usuário pela sessão:
  1. `app/api/account/delete`: exclusão da própria conta;
  2. `features/coach/actions.ts`: gravação da resposta do assistente e das
     sugestões. O cliente não pode inserir mensagens `assistant` nem sugestões
     (migration 08). Assim ninguém forja uma "sugestão da IA" para o próprio plano
     ou para o do par.

## Matriz de permissões

"Par" é o outro membro do mesmo casal. Usuários de outros casais não veem nada.

| Dado | Dono | Par (parceira/o) | Par administrador | Outro casal |
|---|---|---|---|---|
| Perfil público (nome, foto) | lê/edita | lê | lê | — |
| `profile_private` (nascimento, altura, peso, limitações) | lê/edita | — | — | — |
| Planejamentos | tudo | lê se `share_plans` | **cria/edita/exclui** (`can_manage_plans_of`) | — |
| Sessões, séries, cargas | grava só as próprias | lê apenas sessões em que **também** participa (treino juntos) | idem par | — |
| Histórico por exercício / estatísticas | lê | lê se `share_progress_stats` | idem par | — |
| Atividade (início/fim de treino) | — | recebe se `share_workout_activity` | idem par | — |
| Notas privadas da sessão | tudo | — | — | — |
| Recordes | lê | lê se `share_personal_records` | idem par | — |
| Metas individuais | tudo | lê se `share_progress_stats` | idem par | — |
| Metas do casal | lê/edita | lê/edita | lê/edita | — |
| AI Coach (conversas, sugestões) | lê/decide/exclui | — | — | — |
| Cycle Sync (tabelas) | tudo | **nunca** (sem política) | **nunca** | — |
| Cycle Sync (visão do par) | — | só categorias autorizadas via `get_partner_cycle_view()` | idem par | — |
| Auditoria de consentimento | lê (somente inserção pelo trigger) | — | — | — |
| Notificações | lê/marca/exclui | — | — | — |

Administrar o treino do par **não** dá acesso a saúde, ciclo ou observações. A
função `can_manage_plans_of` cobre apenas tabelas de planejamento.

## Treinar juntos

Cada participante tem seus próprios registros (`workout_session_participants`,
`workout_session_exercises`, `workout_sets`). Triggers impedem gravar séries na
participação de outra pessoa. Cargas nunca são copiadas: `copy_plan_day_to_participant`
usa o plano e o histórico (`last_load_for`) **de cada um**. Os eventos de Realtime
(`shared_session_events`) só são entregues a participantes da sessão.

## Cycle Sync

- Tabelas com RLS apenas para a própria usuária. Não existe política para o par.
- O par só recebe dados por `get_partner_cycle_view()`, que confere o consentimento
  em toda chamada e nunca devolve observações, histórico ou datas de registros.
- Preferências: o cliente só altera as colunas de consentimento (grant por coluna).
  Cada mudança gera uma linha em `cycle_consent_audit` (trigger).
- IA: `get_my_cycle_ai_context()` só devolve dados com `module_enabled` e
  `allow_ai_usage`. Mesmo assim, o usuário precisa marcar "Cycle Sync" na conversa.
- Sem estimativa de ovulação ou fertilidade. A previsão só aparece com pelo menos 2
  intervalos entre 21 e 45 dias, variação ≤ 7 dias e sem ciclo marcado como irregular.

## AI Coach

- O contexto enviado ao provedor é montado no servidor só com as categorias
  marcadas na conversa (`services/coach.ts`). Dados físicos e o ciclo ficam
  desmarcados por padrão.
- A resposta segue um schema (`lib/ai/schema.ts`). As operações sugeridas são
  revalidadas contra o plano real (IDs, catálogo, limites) antes de serem exibidas.
- Nada é aplicado sem confirmação. `decide_ai_suggestion` aplica as operações em
  transação e confere de novo que o plano pertence ao usuário.
- Sem chave configurada a página informa que a integração não está ativa. Não há
  respostas simuladas.

## Logs

Erros vão para o log do servidor sem conteúdo de saúde, ciclo ou mensagens do
coach. Os erros mostrados ao usuário passam por `friendlyError`, que não expõe
detalhes internos.

## Testes que cobrem isto

`tests/integration/*.test.ts` rodam contra um Supabase real (local) com usuários
de teste e conferem, entre outros pontos:

- isolamento entre casais;
- par sem acesso a dados privados e ao ciclo;
- admin sem acesso à saúde;
- dono forçado pelo banco;
- revogação imediata;
- auditoria;
- impossibilidade de forjar sugestões da IA;
- Realtime restrito aos participantes.
