-- Quem pode mandar mensagem pela aba Conversas, e como (Lucca, 28/11/2026): "só a Amanda, a Thaís
-- e a Stella, por enquanto". A Amanda é a IA (n8n), não passa pela aba; aqui entram as pessoas.
--
-- O nome que o cliente vê:
--  · Meta (o destino, logo): ninguém assina; o dash escreve `*assinatura*` na primeira linha. Basta a
--    linha aqui: não precisa de token pessoal.
--  · Uazapi (hoje): a integração assina sozinha com o usuário do Chatwoot que postou; com o token da
--    integração saía "*Lucca*". Para mandar por aqui antes da Meta, a pessoa precisa do token PESSOAL
--    dela num secret da function `conversas` (`segredo` = só o NOME do secret; o token nunca fica no
--    banco). Sem ele, a function recusa em vez de assinar errado.
-- Sem linha aqui a pessoa vê a aba mas não envia. Rodar um comando por vez no SQL Editor (WAF).

create table if not exists public.conversas_remetentes (
  user_id            uuid primary key references auth.users(id) on delete cascade,
  chatwoot_agente_id integer,                      -- usuário dela no Chatwoot (conta 1), se tiver
  assinatura         text not null,                -- o nome que o cliente vê na Meta: *Thaís*
  segredo            text check (segredo ~ '^CHATWOOT_TOKEN_[A-Z_]+$'),  -- só para a Uazapi
  ativo              boolean not null default true
);

alter table public.conversas_remetentes enable row level security;

-- cada pessoa só vê a própria linha (a tela usa para mostrar ou não o campo de mensagem)
drop policy if exists conversas_remetentes_ver on public.conversas_remetentes;
create policy conversas_remetentes_ver on public.conversas_remetentes
  for select to authenticated using (user_id = auth.uid());

-- Thaís (agente 6 no Chatwoot) e Stella (agente 3)
insert into public.conversas_remetentes (user_id, chatwoot_agente_id, assinatura, segredo) values
  ('b567dac6-b435-4b6a-b35a-dc6f1b6d44bc', 6, 'Thaís', 'CHATWOOT_TOKEN_THAIS'),
  ('e5c65d53-8638-47c8-8166-a64b2cb63820', 3, 'Stella', 'CHATWOOT_TOKEN_STELLA')
  on conflict (user_id) do nothing;
