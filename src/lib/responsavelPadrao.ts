import { DEFAULT_RESPONSAVEL, RESPONSAVEIS } from './constants'

/**
 * Quem entra pré-selecionado como responsável do orçamento.
 *
 * O responsável é a rota de WhatsApp no n8n (switch Qual_Responsavel), por isso
 * a lista é fixa. O nome do perfil só vale quando bate com um nome da lista —
 * inteiro ou pelo primeiro nome ("Stella Andrade Pavanello" → "Stella"). Fora
 * disso cai em "Sombrear", que é o que a tela sempre fez.
 */
const norm = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase()

export function responsavelPadrao(
  nomePerfil: string | null | undefined,
  lista: readonly string[] = RESPONSAVEIS,
): string {
  const nome = norm(nomePerfil ?? '')
  if (!nome) return DEFAULT_RESPONSAVEL
  const inteiro = lista.find(r => norm(r) === nome)
  if (inteiro) return inteiro
  const primeiro = nome.split(' ')[0]
  // só nomes de uma palavra: "Persianas de Fábrica" não é o primeiro nome de ninguém
  return lista.find(r => !norm(r).includes(' ') && norm(r) === primeiro) ?? DEFAULT_RESPONSAVEL
}

/**
 * O responsável que a tela mostra: o escolhido à mão vence; sem escolha, o padrão
 * do perfil. Rascunho antigo não tem a marca `manual` — nele, qualquer nome
 * diferente de "Sombrear" só pode ter sido escolhido por alguém.
 */
export function responsavelEfetivo(
  form: { responsavel?: string | null; responsavelManual?: boolean },
  nomePerfil: string | null | undefined,
): string {
  const salvo = (form.responsavel ?? '').trim()
  const escolhido = form.responsavelManual === true || (!!salvo && salvo !== DEFAULT_RESPONSAVEL)
  return escolhido && salvo ? salvo : responsavelPadrao(nomePerfil)
}
