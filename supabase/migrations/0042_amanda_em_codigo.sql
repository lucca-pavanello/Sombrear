-- Amanda em código (28/11/2026): as tabelas das edge functions amanda-entrada e amanda-resposta, que substituem
-- o workflow "Amanda | Agente principal" do n8n no dia da API oficial da Meta. Molde: a 0002 do motor do MIP
-- (motor_controle, motor_entrada, motor_trava, motor_execucoes), com o prefixo amanda_.
-- NADA LIGA AQUI: amanda_controle.modo nasce 'desligado'. Nenhuma tabela existente muda.
-- Só a service_role mexe (RLS ligada, sem política). Rodar UM comando por vez no SQL Editor (WAF).

-- o modo, lido a cada mensagem: desligado | sombra (roda e não envia) | ativo (responde)
create table if not exists public.amanda_controle (
  id            integer primary key default 1 check (id = 1),
  modo          text not null default 'desligado' check (modo in ('desligado', 'sombra', 'ativo')),
  atualizado_por text,
  atualizado_em timestamptz not null default now()
);

insert into public.amanda_controle (id, modo, atualizado_por) values (1, 'desligado', 'migration 0042') on conflict (id) do nothing;

-- a pilha de mensagens (o buffer do Redis no n8n): uma linha por mensagem do cliente, consumida pela rajada
create table if not exists public.amanda_entrada (
  id            bigserial primary key,
  mensagem_id   text not null unique,
  conversa      bigint not null,
  telefone      text not null,
  conteudo      text,
  criado_em     timestamptz not null default now(),
  consumida_por text,
  consumida_em  timestamptz
);

create index if not exists amanda_entrada_pendentes on public.amanda_entrada (telefone, id) where consumida_por is null;

-- uma resposta por vez por telefone
create table if not exists public.amanda_trava (
  telefone text primary key,
  dono     text not null,
  ate      timestamptz not null
);

-- o $getWorkflowStaticData do n8n (memória das perguntas de cortina do handoff) e o que o Redis guardava
-- (resposta interrompida, mensagens já resgatadas)
create table if not exists public.amanda_estado (
  chave         text primary key,
  valor         jsonb,
  atualizado_em timestamptz not null default now()
);

-- cada rodada: o que entrou, o que a IA respondeu, o que saiu (na sombra, o que teria saído)
create table if not exists public.amanda_execucoes (
  id             text primary key,
  modo           text not null,
  telefone       text not null,
  conversa       bigint,
  inicio         timestamptz not null default now(),
  fim            timestamptz,
  status         text,
  entrada        text,
  resposta       text,
  bolhas         jsonb,
  enviadas       integer,
  interrompida   boolean,
  handoff        jsonb,
  ferramentas    jsonb,
  erro           text,
  tokens_entrada integer,
  tokens_saida   integer
);

create index if not exists amanda_execucoes_inicio on public.amanda_execucoes (inicio desc);

-- todo aviso interno (grupo da equipe, alerta de falha), mesmo o que não saiu: sem a instância de avisos
-- configurada, é aqui que ele fica
create table if not exists public.amanda_avisos (
  id       bigserial primary key,
  criado_em timestamptz not null default now(),
  tipo     text not null,
  texto    text not null,
  enviado  boolean not null,
  canal    text not null,
  conversa bigint
);

alter table public.amanda_controle enable row level security;
alter table public.amanda_entrada enable row level security;
alter table public.amanda_trava enable row level security;
alter table public.amanda_estado enable row level security;
alter table public.amanda_execucoes enable row level security;
alter table public.amanda_avisos enable row level security;

-- consome a rajada: as pendentes do telefone até p_ate, em ordem, marcadas com a execução
create or replace function public.amanda_consumir(p_telefone text, p_ate bigint, p_execucao text)
returns table (id bigint, conteudo text)
language sql security definer set search_path = public as $$
  update public.amanda_entrada e set consumida_por = p_execucao, consumida_em = now()
   where e.telefone = p_telefone and e.id <= p_ate and e.consumida_por is null
  returning e.id, e.conteudo;
$$;

-- a trava: pega se está livre ou vencida
create or replace function public.amanda_pegar_trava(p_telefone text, p_dono text, p_segundos integer)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  insert into public.amanda_trava (telefone, dono, ate) values (p_telefone, p_dono, now() + make_interval(secs => p_segundos))
  on conflict (telefone) do update set dono = excluded.dono, ate = excluded.ate
   where public.amanda_trava.ate < now() or public.amanda_trava.dono = excluded.dono;
  return exists (select 1 from public.amanda_trava where telefone = p_telefone and dono = p_dono);
end;
$$;

-- o "Postgres | CRM segue vivo" do n8n, igual (inclusive o resumo_conversa que nasce nulo: nullif($5, $5)).
-- jsonb_populate_record converte cada valor pro tipo da coluna, como o n8n faz com os parâmetros da query.
create or replace function public.amanda_crm_segue_vivo(p_identificador text, p_whatsapp text, p_nome text, p_labels text, p_conta text, p_conversa text)
returns void
language sql security definer set search_path = public as $$
  insert into public.crm_sombrear_ia
    (identificador_usuario, whatsapp, nome, inicio_atendimento, timestamp_ultima_msg, chatwoot_labels, resumo_conversa, id_conta_chatwoot, id_conversa_chatwoot)
  select r.identificador_usuario, r.whatsapp, r.nome, r.inicio_atendimento, r.timestamp_ultima_msg, r.chatwoot_labels, null, r.id_conta_chatwoot, r.id_conversa_chatwoot
    from jsonb_populate_record(null::public.crm_sombrear_ia, jsonb_build_object(
      'identificador_usuario', p_identificador, 'whatsapp', p_whatsapp, 'nome', nullif(p_nome, ''), 'inicio_atendimento', now(),
      'timestamp_ultima_msg', now(), 'chatwoot_labels', p_labels, 'id_conta_chatwoot', nullif(p_conta, ''), 'id_conversa_chatwoot', nullif(p_conversa, ''))) r
  on conflict (identificador_usuario) do update set
    timestamp_ultima_msg = now(),
    chatwoot_labels      = excluded.chatwoot_labels,
    nome                 = coalesce(nullif(public.crm_sombrear_ia.nome, ''), excluded.nome),
    id_conta_chatwoot    = coalesce(public.crm_sombrear_ia.id_conta_chatwoot, excluded.id_conta_chatwoot),
    id_conversa_chatwoot = coalesce(public.crm_sombrear_ia.id_conversa_chatwoot, excluded.id_conversa_chatwoot);
$$;

revoke all on function public.amanda_consumir(text, bigint, text) from public, anon, authenticated;
revoke all on function public.amanda_pegar_trava(text, text, integer) from public, anon, authenticated;
revoke all on function public.amanda_crm_segue_vivo(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.amanda_consumir(text, bigint, text) to service_role;
grant execute on function public.amanda_pegar_trava(text, text, integer) to service_role;
grant execute on function public.amanda_crm_segue_vivo(text, text, text, text, text, text) to service_role;

-- conferência: tem que voltar 'desligado'
select modo from public.amanda_controle where id = 1;
