-- Quem pode mandar mensagem pela aba Conversas, e como (Lucca, 28/11/2026): "só a Amanda, a Thaís
-- e a Stella, por enquanto". A Amanda é a IA (n8n), não passa pela aba; aqui entram as pessoas.
--
-- Cada pessoa envia com o token PESSOAL dela no Chatwoot. A integração Uazapi↔Chatwoot assina a
-- mensagem no WhatsApp com o nome do usuário do Chatwoot que postou: com o token da integração
-- ("Lucca") toda resposta do dash chegava ao cliente como "*Lucca*". Com o token dela, sai o nome dela.
--
-- O token NUNCA fica no banco: `segredo` é só o NOME do secret da edge function `conversas`
-- (supabase secrets set CHATWOOT_TOKEN_THAIS=...). Sem linha aqui, ou sem o secret, a pessoa vê a
-- aba mas não envia. Rodar um comando por vez no SQL Editor (WAF).

create table if not exists public.conversas_remetentes (
  user_id            uuid primary key references auth.users(id) on delete cascade,
  chatwoot_agente_id integer not null,             -- usuário dela no Chatwoot (conta 1)
  segredo            text not null check (segredo ~ '^CHATWOOT_TOKEN_[A-Z_]+$'),
  ativo              boolean not null default true
);

alter table public.conversas_remetentes enable row level security;

-- cada pessoa só vê a própria linha (a tela usa para mostrar ou não o campo de mensagem)
drop policy if exists conversas_remetentes_ver on public.conversas_remetentes;
create policy conversas_remetentes_ver on public.conversas_remetentes
  for select to authenticated using (user_id = auth.uid());

-- Thaís (agente 6 no Chatwoot) e Stella (agente 3)
insert into public.conversas_remetentes (user_id, chatwoot_agente_id, segredo) values
  ('b567dac6-b435-4b6a-b35a-dc6f1b6d44bc', 6, 'CHATWOOT_TOKEN_THAIS'),
  ('e5c65d53-8638-47c8-8166-a64b2cb63820', 3, 'CHATWOOT_TOKEN_STELLA')
  on conflict (user_id) do nothing;
