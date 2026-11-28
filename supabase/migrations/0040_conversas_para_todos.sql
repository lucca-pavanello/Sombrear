-- Aba Conversas aberta para todo usuário aprovado (Lucca, 28/11/2026): "por hora deixa com
-- todos que têm acesso". A permissão continua existindo; quem não deve ver é desligado em
-- Admin › Permissões. Aplicado em produção em 28/11/2026, um comando por vez.

update public.profiles set pode_conversas = true where approved and pode_conversas is distinct from true;

alter table public.profiles alter column pode_conversas set default true;
