-- Etiquetas na aba Conversas (como no WhatsApp Business e no CRM da MIP).
--
-- A etiqueta continua sendo a do Chatwoot, na conversa (`conversas_estado.etiquetas`, que o
-- webhook já espelha). É a mesma lista que a Amanda usa: ela põe e tira sozinha as dela
-- (lead-quente, orcamento-enviado, quer-fechar...) e a `humano` pausa a IA. A equipe põe as
-- outras pelo dash, pela edge function `conversas` (ação `etiquetas`).
--
-- O que mora aqui é só o catálogo: o nome bonito e a cor de cada etiqueta. Etiqueta que está
-- numa conversa e não tem linha aqui aparece cinza, com o próprio nome.
--
-- Rodar um comando por vez no SQL Editor (o WAF do Supabase derruba o arquivo inteiro).

-- 1) O catálogo
create table if not exists public.etiquetas_conversas (
  nome      text primary key check (nome ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(nome) <= 40),  -- como o Chatwoot grava
  rotulo    text not null check (length(btrim(rotulo)) between 1 and 40),                       -- como a tela mostra
  cor       text not null default 'cinza'
            check (cor in ('cinza', 'vermelho', 'laranja', 'ambar', 'verde', 'azul', 'violeta', 'rosa')),
  criada_em timestamptz not null default now()
);

alter table public.etiquetas_conversas enable row level security;

drop policy if exists etiquetas_conversas_ver on public.etiquetas_conversas;
create policy etiquetas_conversas_ver on public.etiquetas_conversas
  for select to authenticated using (public.eh_aprovado());

drop policy if exists etiquetas_conversas_criar on public.etiquetas_conversas;
create policy etiquetas_conversas_criar on public.etiquetas_conversas
  for insert to authenticated with check (public.eh_aprovado());

drop policy if exists etiquetas_conversas_editar on public.etiquetas_conversas;
create policy etiquetas_conversas_editar on public.etiquetas_conversas
  for update to authenticated using (public.eh_aprovado()) with check (public.eh_aprovado());

-- apagar tira a etiqueta das conversas no Chatwoot: só pela function (service role)

-- 2) As que já existem: as da Amanda e as que a equipe criou no Chatwoot
insert into public.etiquetas_conversas (nome, rotulo, cor) values
  ('quer-fechar', 'Quer fechar', 'verde'),
  ('lead-quente', 'Lead quente', 'vermelho'),
  ('lead-morno', 'Lead morno', 'laranja'),
  ('lead-frio', 'Lead frio', 'azul'),
  ('lead-gelado', 'Lead gelado', 'cinza'),
  ('descarte', 'Descarte', 'cinza'),
  ('orcamento-enviado', 'Orçamento enviado', 'violeta'),
  ('montar-pedido', 'Montar pedido', 'ambar'),
  ('falta-pagar', 'Falta pagar', 'rosa'),
  ('ligacao', 'Ligação', 'azul'),
  ('resolvendo-st', 'Resolvendo ST', 'laranja')
on conflict (nome) do nothing;

-- 3) A lista da aba passa a trazer as etiquetas da conversa (coluna nova no fim; o resto igual à 0039)
create or replace view public.conversas_sombrear
with (security_invoker = true) as
with resumo as (
  select m.conversa_id,
         max(m.inbox_id) as inbox_id,
         max(m.telefone) as telefone,
         (array_agg(m.lead_id order by m.enviada_em desc) filter (where m.lead_id is not null))[1] as lead_id,
         max(m.enviada_em) filter (where m.autor = 'cliente') as ultima_recebida_em,
         count(*) as total_mensagens
    from public.mensagens_sombrear m
   where not m.privada
   group by m.conversa_id
), ultima as (
  select distinct on (m.conversa_id)
         m.conversa_id, m.enviada_em, m.autor, m.conteudo, m.excluida,
         m.anexos -> 0 ->> 'tipo' as anexo_tipo
    from public.mensagens_sombrear m
   where not m.privada
   order by m.conversa_id, m.enviada_em desc, m.id desc
)
select r.conversa_id,
       r.inbox_id,
       r.telefone,
       r.lead_id,
       l.nome,
       u.enviada_em as ultima_mensagem_em,
       u.autor as ultimo_autor,
       case when u.excluida then null else left(u.conteudo, 160) end as ultimo_conteudo,
       u.anexo_tipo as ultimo_anexo_tipo,
       r.ultima_recebida_em,
       r.total_mensagens,
       cx.canal,
       coalesce(cx.canal = 'meta', false) as janela_meta,
       coalesce(cx.ativa, false) as pode_enviar,
       coalesce(e.status, 'open') as status,
       case when e.conversa_id is not null then 'humano' = any (e.etiquetas)
            else coalesce('humano' = any (string_to_array(replace(lower(l.chatwoot_labels), ' ', ''), ',')), false)
                 or lower(btrim(coalesce(l.precisa_humano, ''))) = 'sim'
       end as ia_pausada,
       case when ld.nao_lida then true
            when ld.lida_em is null then u.autor = 'cliente'
            else coalesce(r.ultima_recebida_em > ld.lida_em, false)
       end as nao_lida,
       coalesce(e.etiquetas, '{}') as etiquetas
  from resumo r
  join ultima u on u.conversa_id = r.conversa_id
  left join public.crm_sombrear_ia l on l.id = r.lead_id
  left join public.conversas_estado e on e.conversa_id = r.conversa_id
  left join public.caixas_whatsapp cx on cx.inbox_id = r.inbox_id
  left join public.conversas_lidas ld on ld.conversa_id = r.conversa_id and ld.user_id = auth.uid();
