-- Testar IA (10/12/2026): o que a equipe marca na sub-aba "Testar IA" do Agente IA, no molde do CRM da MIP
-- (crm.agente_teste_feedback, 0063 e 0073 de lá). Cada resposta da Amanda de teste recebe "bom" ou "corrigir"
-- com o que estava errado; a conversa até ali vai junto, para quem revisa reproduzir.
--
-- Uma correção vale NA HORA só na conversa de teste (a function amanda-teste põe por cima do prompt). Ela NÃO
-- muda a Amanda do WhatsApp: fica aqui como proposta pendente até alguém levar para o prompt de verdade (n8n)
-- e marcar incorporada_em. retirada_em = quem testou tirou pela tela (escreveu errado, mudou de ideia).
--
-- Quem lê e grava é a function, com a service role, depois de conferir que a pessoa está aprovada e tem
-- pode_agente_ia. A tela não lê nem escreve direto: RLS ligada e nenhuma política.
-- Rodar UM comando por vez no SQL Editor (WAF). Idempotente.

create table if not exists public.amanda_teste_feedback (
  id             bigint generated always as identity primary key,
  user_id        uuid not null,
  autor          text not null default '',
  sessao_id      text not null,
  nota           text not null check (nota in ('bom', 'corrigir')),
  comentario     text not null default '' check (length(comentario) <= 2000),
  -- [{ autor: 'cliente'|'agente', texto }] até a resposta avaliada (inclusive)
  conversa       jsonb not null,
  resposta       text not null,
  -- a data da foto do n8n com que a resposta foi gerada (vivo/origem.ts, agente)
  versao         text not null default '',
  criado_em      timestamptz not null default now(),
  retirada_em    timestamptz,
  incorporada_em timestamptz,
  incorporada_por text
);

create index if not exists amanda_teste_feedback_em_uso on public.amanda_teste_feedback (criado_em desc)
  where nota = 'corrigir' and retirada_em is null and incorporada_em is null;

alter table public.amanda_teste_feedback enable row level security;

revoke all on public.amanda_teste_feedback from anon, authenticated;

grant select, insert, update on public.amanda_teste_feedback to service_role;

-- conferência: tem que voltar 0
select count(*) from public.amanda_teste_feedback;
