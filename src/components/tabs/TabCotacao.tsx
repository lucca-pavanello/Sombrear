import React, { useState, useEffect, useRef, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  CheckCircle2, Loader2, Trash2, Home, User, AlertCircle, RefreshCw, ChevronDown, History,
} from 'lucide-react'
import { CustomSelect } from '@/components/ui/CustomSelect'
import { cn } from '@/lib/utils'
import { Interruptor, BotaoAdicionar } from '@/components/ui/primitives'
import { useToast } from '@/hooks/useToast'
import Toaster from '@/components/ui/Toaster'
import { useModelosTecidos } from '@/hooks/useModelosTecidos'
import { useHistoricoCliente, resumoHistorico } from '@/hooks/useHistoricoCliente'
import { usePrecosCortinaTecidos } from '@/hooks/usePrecos'
import { useProfile } from '@/hooks/useProfile'
import { usePrecoAoVivo } from '@/hooks/usePrecoAoVivo'
import { SUGESTOES_AMBIENTE, DEFAULT_RESPONSAVEL } from '@/lib/constants'
import { useResponsaveis } from '@/hooks/useResponsaveis'
import { supabase } from '@/lib/supabase'
import { campo, cartao, rotulo } from '@/components/shared/estilos'
import SectionHeader from '@/components/shared/SectionHeader'
import { Confirmar } from '@/components/conversas/pecas'
import {
  MAIS_BARATO, MODEL_PH50, PH50_ACABAMENTOS, persianaFilled, precisaDePedido, pretaIndisponivel,
  subtotalAmbiente,
  type Ambiente, type LinhaResumo, type Medida, type Persiana, type TipoAmbiente,
} from '@/lib/orcamentoCompleto'
import type { CortinaConfig } from '@/lib/cortina'
import { responsavelEfetivo } from '@/lib/responsavelPadrao'
import CamposPersiana, { Req, type CampoPersiana } from '@/components/calcular/CamposPersiana'
import CamposCortina, { novaMedidaCortina } from '@/components/calcular/CamposCortina'
import SeletorTipoAmbiente from '@/components/calcular/SeletorTipoAmbiente'
import ResumoOrcamento from '@/components/calcular/ResumoOrcamento'
import BarraResumoMobile from '@/components/calcular/BarraResumoMobile'

/* ─── Constants ─────────────────────────────────────────── */
const DRAFT_KEY = 'sombrear-cotacao-draft-v3'
const FORM_ID = 'form-orcamento-completo'
/**
 * Categorias do "mais barato" (economico_tipo). Vêm do banco (view
 * precos_tipos_tecido), então uma categoria nova criada pela loja aparece
 * sozinha aqui — sem depender de alguém lembrar de mexer no código.
 */
const ROTULO_TIPO: Record<string, string> = {
  blackout: 'Blackout', tela_solar: 'Tela Solar', decorativo: 'Decorativo',
  // pedido da loja (18/08): o "mais barato" separa tela solar 1% (mais fechada) de 3%
  tela_solar_1: 'Tela Solar 1%', tela_solar_3: 'Tela Solar 3%',
}
const rotularTipo = (t: string) =>
  ROTULO_TIPO[t] ?? t.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
const normTecido = (s: string) => s.toUpperCase().replace(/\s+/g, ' ').trim()
const numBR = (v: string) => parseFloat(String(v).replace(',', '.')) || 0
const brl = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/* ─── Types ──────────────────────────────────────────────── */
interface FormState {
  responsavel: string
  /** true quando alguém escolheu o responsável no seletor — aí o padrão do perfil não mexe mais */
  responsavelManual?: boolean
  whatsapp: boolean
  cliente: string
  /** WhatsApp do cliente — opcional, mas é o que permite cobrar depois */
  telefone: string
}

/* ─── Helpers ────────────────────────────────────────────── */
type IdRef = React.MutableRefObject<number>

function newMedida(nextIdRef: IdRef): Medida {
  return { id: nextIdRef.current++, largura: '', altura: '', quantidade: '1' }
}

function newPersiana(nextIdRef: IdRef): Persiana {
  return { id: nextIdRef.current++, modelo: '', tecido: '', cor_ferragem: 'Sem', acabamento: 'Sem', bando_unico: false, bando_largura: '', bando_qtd: '', economico_tipo: 'Qualquer', medidas: [newMedida(nextIdRef)] }
}

function copyPersiana(p: Persiana, nextIdRef: IdRef): Persiana {
  return { ...p, id: nextIdRef.current++, medidas: [newMedida(nextIdRef)] }
}

function newCortina(nextIdRef: IdRef): CortinaConfig {
  return {
    id: nextIdRef.current++, modelo: 'wave', tecido: '', forro: null, suporte: 'trilho_simples',
    franzido: false, franzidoTecido: null, incluirColocacao: false, medidas: [novaMedidaCortina()],
  }
}

function newAmbiente(nextIdRef: IdRef): Ambiente {
  return { id: nextIdRef.current++, ambiente: '', tipo: 'persiana', persianas: [newPersiana(nextIdRef)], cortinas: [], collapsed: false }
}

const cortinaFilled = (c: CortinaConfig) =>
  !!c.tecido && c.medidas.length > 0 && c.medidas.every(m => numBR(m.largura) > 0 && numBR(m.altura) > 0)

function ambienteFilled(a: Ambiente) {
  return a.tipo === 'cortina'
    ? a.cortinas.length > 0 && a.cortinas.every(cortinaFilled)
    : a.persianas.length > 0 && a.persianas.every(persianaFilled)
}

/** já tem algo digitado — trocar o tipo do ambiente apaga isto, então pede confirmação */
function ambienteTemDados(a: Ambiente) {
  return a.tipo === 'cortina'
    ? a.cortinas.some(c => c.tecido || c.medidas.some(m => m.largura || m.altura))
    : a.persianas.some(p => p.modelo || p.tecido || p.medidas.some(m => m.largura || m.altura))
}

const INITIAL_FORM: FormState = { responsavel: DEFAULT_RESPONSAVEL, whatsapp: false, cliente: '', telefone: '' }

function loadDraft(): { form: FormState; ambientes: Ambiente[] } | null {
  try {
    const s = localStorage.getItem(DRAFT_KEY)
    if (!s) return null
    const draft = JSON.parse(s)
    if (!draft?.ambientes?.[0]?.persianas) return null
    // Force expand all ambientes on draft load
    draft.ambientes = draft.ambientes.map((a: Ambiente) => ({
      ...a,
      collapsed: false,
      // rascunho de antes da cortina: todo ambiente era de persiana
      tipo: a.tipo === 'cortina' ? 'cortina' : 'persiana',
      cortinas: a.cortinas ?? [],
      persianas: a.persianas.map(p => ({
        ...p,
        economico_tipo: p.economico_tipo ?? 'Qualquer',
        bando_unico: p.bando_unico ?? !!(p.bando_largura || p.bando_qtd),
      })),
    }))
    // quem decide o nome mostrado é responsavelEfetivo (perfil x escolha manual)
    if (!draft.form.responsavel) draft.form.responsavel = DEFAULT_RESPONSAVEL
    return draft
  } catch { return null }
}

/* ─── Component ──────────────────────────────────────────── */
export default function TabCotacao() {
  const navigate = useNavigate()
  const responsaveis = useResponsaveis()
  const { data: perfil } = useProfile()
  const nextIdRef = useRef(1)
  const notifyChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null)
  const notifyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Limpa canal de notificação ao desmontar
  useEffect(() => {
    return () => {
      if (notifyChannelRef.current) supabase.removeChannel(notifyChannelRef.current)
      if (notifyTimeoutRef.current) clearTimeout(notifyTimeoutRef.current)
    }
  }, [])
  const draftRef = useRef(loadDraft())
  const [form, setForm] = useState<FormState>(() => draftRef.current?.form ?? INITIAL_FORM)
  const [ambientes, setAmbientes] = useState<Ambiente[]>(() => draftRef.current?.ambientes ?? [newAmbiente(nextIdRef)])
  const [isLoading, setIsLoading] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [resetCountdown, setResetCountdown] = useState<number | null>(null)
  const resetTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const newAmbienteRef = useRef<HTMLDivElement>(null)
  const newPersianaRefs = useRef<Record<number, HTMLDivElement | null>>({})
  /** troca de tipo esperando o "sim" (o ambiente já tem dados) */
  const [trocaPendente, setTrocaPendente] = useState<{ ambienteId: number; tipo: TipoAmbiente } | null>(null)
  /** cortinas já gravadas numa tentativa em que o envio das persianas falhou — não gravar de novo */
  const cortinasGravadasRef = useRef<{ assinatura: string; pedidoId: string | null; ids: string[] } | null>(null)
  // Sync nextIdRef to max id in loaded draft to avoid id collisions
  useEffect(() => {
    const allIds = ambientes.flatMap(a => [
      a.id,
      ...a.persianas.flatMap(p => [p.id, ...p.medidas.map(m => m.id)]),
      ...a.cortinas.map(c => c.id),
    ])
    if (allIds.length > 0) nextIdRef.current = Math.max(...allIds) + 1
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const { toasts, toast, dismiss } = useToast()

  const { data: catalogoData, isLoading: catalogoLoading, isError: catalogoError, refetch: catalogoRefetch } = useModelosTecidos()
  const modelos = catalogoData?.modelos ?? []
  const tecidosPorModelo = catalogoData?.tecidosPorModelo ?? {}

  const { data: tecidosCortina } = usePrecosCortinaTecidos()
  const opcoesTecidoCortina = useMemo(
    () => (tecidosCortina ?? []).filter(t => t.tipo === 'tecido').map(t => t.nome), [tecidosCortina])
  const opcoesForroCortina = useMemo(
    () => (tecidosCortina ?? []).filter(t => t.tipo === 'forro').map(t => t.nome), [tecidosCortina])

  /* ── Promoções vigentes (view segura, sem preços) ── */
  const { data: promoData } = useQuery({
    queryKey: ['promocoes-ativas'],
    queryFn: async () => {
      const { data, error } = await supabase.from('precos_promocoes_ativas').select('nome, desconto_pct, promo_fim')
      if (error) throw error
      return data as { nome: string; desconto_pct: number; promo_fim: string }[]
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
  const promoPorTecido = useMemo(() => {
    const mapa = new Map<string, { desconto_pct: number; promo_fim: string }>()
    for (const p of promoData ?? []) mapa.set(normTecido(p.nome), p)
    return mapa
  }, [promoData])

  const { data: historicoCliente } = useHistoricoCliente(form.cliente)

  /* categorias de tecido, do banco — alimentam o seletor do "mais barato" */
  const { data: tiposTecido } = useQuery({
    queryKey: ['tipos-tecido'],
    queryFn: async () => {
      const { data, error } = await supabase.from('precos_tipos_tecido').select('tipo, tecidos')
      if (error) throw error
      return data as { tipo: string; tecidos: number }[]
    },
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
  const opcoesEconomico = useMemo(() => ([
    { value: 'Qualquer', label: 'Qualquer tecido' },
    ...(tiposTecido ?? []).map(t => ({
      value: t.tipo,
      label: `${rotularTipo(t.tipo)} (${t.tecidos} tecido${t.tecidos > 1 ? 's' : ''})`,
    })),
  ]), [tiposTecido])

  const responsavel = responsavelEfetivo(form, perfil?.full_name)
  const preco = usePrecoAoVivo(ambientes)

  /* ── Auto-save draft ── */
  useEffect(() => {
    if (isSuccess) return
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ form, ambientes }))
  }, [form, ambientes, isSuccess])

  /* ── Cleanup timer ── */
  useEffect(() => {
    return () => { if (resetTimerRef.current) clearInterval(resetTimerRef.current) }
  }, [])

  /* ── State helpers ── */
  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm(f => ({ ...f, [key]: value }))
  }

  const mudarAmbiente = (ambienteId: number, fn: (a: Ambiente) => Ambiente) =>
    setAmbientes(prev => prev.map(a => a.id === ambienteId ? fn(a) : a))
  const mudarPersiana = (ambienteId: number, persianaId: number, fn: (p: Persiana) => Persiana) =>
    mudarAmbiente(ambienteId, a => ({ ...a, persianas: a.persianas.map(p => p.id === persianaId ? fn(p) : p) }))
  const mudarCortina = (ambienteId: number, cortinaId: number, patch: Partial<CortinaConfig>) =>
    mudarAmbiente(ambienteId, a => ({ ...a, cortinas: a.cortinas.map(c => c.id === cortinaId ? { ...c, ...patch } : c) }))

  function setPersianaField(ambienteId: number, persianaId: number, key: CampoPersiana, value: string | boolean) {
    mudarPersiana(ambienteId, persianaId, p => ({ ...p, [key]: value }))
  }

  function setPersianaModelo(ambienteId: number, persianaId: number, modelo: string) {
    mudarPersiana(ambienteId, persianaId, p => {
      const acabamento = modelo === MODEL_PH50 && !PH50_ACABAMENTOS.includes(p.acabamento) ? '' : p.acabamento
      return { ...p, modelo, tecido: '', acabamento }
    })
  }

  function setMedidaField(ambienteId: number, persianaId: number, medidaId: number, key: keyof Omit<Medida, 'id'>, value: string) {
    mudarPersiana(ambienteId, persianaId, p => ({ ...p, medidas: p.medidas.map(m => m.id === medidaId ? { ...m, [key]: value } : m) }))
  }

  function addMedida(ambienteId: number, persianaId: number) {
    const nova = newMedida(nextIdRef)
    mudarPersiana(ambienteId, persianaId, p => ({ ...p, medidas: [...p.medidas, nova] }))
  }

  function removeMedida(ambienteId: number, persianaId: number, medidaId: number) {
    mudarPersiana(ambienteId, persianaId, p => ({ ...p, medidas: p.medidas.filter(m => m.id !== medidaId) }))
  }

  function toggleCollapse(ambienteId: number) {
    mudarAmbiente(ambienteId, a => ({ ...a, collapsed: !a.collapsed }))
  }

  function addAmbiente() {
    const novo = newAmbiente(nextIdRef)
    setAmbientes(prev => {
      // Colapsa ambientes preenchidos ao adicionar novo
      const updated = prev.map(a => ambienteFilled(a) ? { ...a, collapsed: true } : a)
      return [...updated, novo]
    })
    requestAnimationFrame(() => {
      newAmbienteRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  function removeAmbiente(id: number) {
    setAmbientes(prev => prev.filter(a => a.id !== id))
  }

  function addPersiana(ambienteId: number) {
    mudarAmbiente(ambienteId, a => {
      const lastP = a.persianas[a.persianas.length - 1]
      const novo = lastP ? copyPersiana(lastP, nextIdRef) : newPersiana(nextIdRef)
      requestAnimationFrame(() => {
        newPersianaRefs.current[novo.id]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      })
      return { ...a, persianas: [...a.persianas, novo] }
    })
  }

  function removePersiana(ambienteId: number, persianaId: number) {
    delete newPersianaRefs.current[persianaId]
    mudarAmbiente(ambienteId, a => ({ ...a, persianas: a.persianas.filter(p => p.id !== persianaId) }))
  }

  /** troca o miolo do ambiente: os campos do outro tipo saem, um item em branco entra */
  function aplicarTipo(ambienteId: number, tipo: TipoAmbiente) {
    mudarAmbiente(ambienteId, a => ({
      ...a, tipo, collapsed: false,
      persianas: tipo === 'persiana' ? [newPersiana(nextIdRef)] : [],
      cortinas: tipo === 'cortina' ? [newCortina(nextIdRef)] : [],
    }))
  }

  function pedirTipo(a: Ambiente, tipo: TipoAmbiente) {
    if (ambienteTemDados(a)) setTrocaPendente({ ambienteId: a.id, tipo })
    else aplicarTipo(a.id, tipo)
  }

  function corrigir(c: NonNullable<LinhaResumo['correcao']>) {
    if (c.tipo === 'branca') setPersianaField(c.ambienteId, c.persianaId, 'cor_ferragem', 'Branca')
    else preco.tentarDeNovo()
  }

  function startResetCountdown() {
    if (resetTimerRef.current) {
      clearInterval(resetTimerRef.current)
      resetTimerRef.current = null
    }
    setResetCountdown(3)
    resetTimerRef.current = setInterval(() => {
      setResetCountdown(prev => {
        if (prev === null || prev <= 1) {
          if (resetTimerRef.current) clearInterval(resetTimerRef.current)
          setIsSuccess(false)
          setForm(INITIAL_FORM)
          setAmbientes([newAmbiente(nextIdRef)])
          localStorage.removeItem(DRAFT_KEY)
          return null
        }
        return prev - 1
      })
    }, 1000)
  }

  function cancelReset() {
    if (resetTimerRef.current) clearInterval(resetTimerRef.current)
    setResetCountdown(null)
    setIsSuccess(false)
  }

  function validate(): string | null {
    const validDecimal = /^\d+(\.\d+)?$/
    if (!responsavel) return 'Responsável é obrigatório.'
    if (!form.cliente.trim()) return 'Cliente é obrigatório.'
    for (let i = 0; i < ambientes.length; i++) {
      const a = ambientes[i]
      const nA = ambientes.length > 1 ? ` (Amb. ${i + 1})` : ''
      if (a.tipo === 'cortina') {
        if (a.cortinas.length === 0) return `Adicione ao menos uma cortina no ambiente ${a.ambiente || i + 1}.`
        for (let j = 0; j < a.cortinas.length; j++) {
          const c = a.cortinas[j]
          const n = `${nA}${a.cortinas.length > 1 ? ` — C${j + 1}` : ''}`
          if (!c.tecido) return `Tecido da cortina é obrigatório${n}.`
          if (c.medidas.length === 0) return `Adicione ao menos uma medida${n}.`
          for (let k = 0; k < c.medidas.length; k++) {
            const m = c.medidas[k]
            const nm = `${n}${c.medidas.length > 1 ? ` — Medida ${k + 1}` : ''}`
            if (!(numBR(m.largura) > 0)) return `Largura inválida${nm}.`
            if (!(numBR(m.altura) > 0)) return `Altura inválida${nm}.`
            if (!(numBR(m.quantidade) >= 1)) return `Quantidade inválida${nm}.`
          }
        }
        // o motor recusou (ex.: suporte sem preço cadastrado): com isso a cortina não grava
        const recusa = preco.porAmbiente.find(r => r.id === a.id)?.linhas.find(l => l.aviso)
        if (recusa?.aviso) return `${recusa.aviso}${nA}`
        continue
      }
      // ambiente é opcional (pedido da loja, 18/08): sem nome, o n8n rotula "Ambiente N" na mensagem
      if (a.persianas.length === 0) return `Adicione ao menos uma persiana no ambiente ${a.ambiente || i + 1}.`
      for (let j = 0; j < a.persianas.length; j++) {
        const p = a.persianas[j]
        const nP = a.persianas.length > 1 ? ` — P${j + 1}` : ''
        const n = `${nA}${nP}`
        if (!p.modelo) return `Modelo é obrigatório${n}.`
        for (const m of p.medidas) {
          if (pretaIndisponivel(p.modelo, p.cor_ferragem, m.largura, m.altura)) {
            return `Ferragem preta não existe em ${m.largura}×${m.altura}m${n} — nessa medida o tubo é 50mm, que só tem em branca. Troque a ferragem para Branca ou ajuste a medida.`
          }
        }
        if (p.modelo === MODEL_PH50 && !PH50_ACABAMENTOS.includes(p.acabamento))
          return `Modelo ${MODEL_PH50} requer acabamento Cadarço ou Fita${n}.`
        if (!p.tecido.trim()) return `Tecido é obrigatório${n}.`
        if (p.medidas.length === 0) return `Adicione ao menos uma medida${n}.`
        for (let k = 0; k < p.medidas.length; k++) {
          const m = p.medidas[k]
          const nM = p.medidas.length > 1 ? ` — Medida ${k + 1}` : ''
          const nm = `${n}${nM}`
          if (!m.largura || !validDecimal.test(m.largura.trim()) || parseFloat(m.largura) <= 0) return `Largura inválida${nm}.`
          if (!m.altura || !validDecimal.test(m.altura.trim()) || parseFloat(m.altura) <= 0) return `Altura inválida${nm}.`
          if (!m.quantidade || parseInt(m.quantidade) < 1) return `Quantidade inválida${nm}.`
        }
      }
    }
    return null
  }

  const verPedido = (chave: string) => ({
    rotulo: 'Ver pedido',
    onClick: () => navigate(`/orcamentos/planilha?pedido=${encodeURIComponent(chave)}`),
  })

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const error = validate()
    if (error) { toast('error', error); return }

    setIsLoading(true)
    const { data: sessionData } = await supabase.auth.getSession()
    const userId = sessionData.session?.user?.id ?? null
    const clienteNome = form.cliente.trim()
    const telefone = form.telefone.replace(/\D/g, '') || null
    /* sem nome, persiana (n8n) e cortina (edge function) recebem o MESMO rótulo:
       "Ambiente N" pela posição na tela — é o que o n8n já fazia sozinho */
    const nomeDe = (a: Ambiente) => a.ambiente.trim() || `Ambiente ${ambientes.indexOf(a) + 1}`
    const deCortina = ambientes.filter(a => a.tipo === 'cortina')
    const dePersiana = ambientes.filter(a => a.tipo === 'persiana')

    try {
      const cortinasCorpo = deCortina.map(a => ({ nome: nomeDe(a), cortinas: a.cortinas }))
      const assinatura = JSON.stringify(cortinasCorpo)
      const jaGravadas = cortinasGravadasRef.current?.assinatura === assinatura ? cortinasGravadasRef.current : null

      /* Mais de uma linha = um pedido só. O n8n grava uma linha por persiana e a
         edge function uma por medida de cortina; o pedido nasce aqui e os dois
         só copiam o pedido_id. Se a criação falhar, o orçamento segue sem
         vínculo — calcular vem primeiro. */
      let pedidoId: string | null = jaGravadas?.pedidoId ?? null
      if (!jaGravadas && precisaDePedido(ambientes)) {
        const { data: ped, error: pedErr } = await supabase
          .from('pedidos').insert({ origem: null, user_id: userId }).select('id').single()
        if (pedErr) console.warn('[TabCotacao] pedido não criado:', pedErr.message)
        else pedidoId = ped.id
      }

      /* Cortinas primeiro: a gravação é tudo-ou-nada e devolve os ids. Se o
         envio das persianas falhar depois, gerar de novo não duplica a cortina. */
      let cortinaIds: string[] = jaGravadas?.ids ?? []
      if (deCortina.length > 0 && !jaGravadas) {
        const { data, error: fnError } = await supabase.functions.invoke('simular', {
          body: { acao: 'salvar_cortinas', cliente: clienteNome, telefone, responsavel, pedido_id: pedidoId, ambientes: cortinasCorpo },
        })
        if (fnError) throw new Error(await detalheDoErro(fnError))
        if (data?.erro) throw new Error(data.erro)
        cortinaIds = data.ids as string[]
        cortinasGravadasRef.current = { assinatura, pedidoId, ids: cortinaIds }
      }

      if (dePersiana.length > 0) {
        const payload = {
          responsavel,
          whatsapp: form.whatsapp,
          cliente: clienteNome,
          telefone,
          fonte: 'planilha',
          user_id: userId,
          pedido_id: pedidoId,
          ambientes: dePersiana.map(a => {
            const aIdx = ambientes.indexOf(a)
            return {
              ambiente: deCortina.length > 0 ? nomeDe(a) : a.ambiente.trim(),
              persianas: a.persianas.flatMap((p, pIdx) =>
                p.medidas.map(m => ({
                  modelo: p.modelo,
                  tecido: p.tecido.trim(),
                  largura: parseFloat(m.largura),
                  altura: parseFloat(m.altura),
                  quantidade: parseInt(m.quantidade) || 1,
                  cor_ferragem: p.cor_ferragem.trim(),
                  acabamento: p.acabamento.trim(),
                  // desmarcado = um bandô por peça, como sempre
                  bando_largura: p.bando_unico ? parseFloat(p.bando_largura.replace(',', '.')) || null : null,
                  bando_quantidade: p.bando_unico ? parseInt(p.bando_qtd) || null : null,
                  persiana_grupo: `a${aIdx}p${pIdx}`,
                  economico_tipo: p.tecido === MAIS_BARATO && p.economico_tipo !== 'Qualquer'
                    ? p.economico_tipo
                    : null,
                }))
              ),
            }
          }),
        }
        const { error: fnError } = await supabase.functions.invoke('n8n-cotacao', { body: payload })
        if (fnError) {
          const detalhe = await detalheDoErro(fnError)
          throw new Error(cortinaIds.length > 0
            ? `As cortinas já estão no pedido, mas as persianas não foram enviadas (${detalhe}). Toque em Gerar de novo: só as persianas serão reenviadas.`
            : detalhe)
        }
      }

      cortinasGravadasRef.current = null
      setIsSuccess(true)
      startResetCountdown()
      const chaveConhecida = pedidoId ?? cortinaIds[0] ?? null
      if (dePersiana.length === 0) {
        toast('success', `Orçamento de ${clienteNome} gerado ✓`, { duration: 8000, acao: chaveConhecida ? verPedido(chaveConhecida) : undefined })
        return
      }
      toast('success', 'Orçamento enviado! Aguarde o resultado…')

      // Escuta o Supabase para notificar quando o n8n terminar de processar
      if (userId) {
        const isWhatsapp = form.whatsapp
        if (notifyChannelRef.current) supabase.removeChannel(notifyChannelRef.current)
        if (notifyTimeoutRef.current) clearTimeout(notifyTimeoutRef.current)

        const ch = supabase
          .channel('cotacao-notify-' + Date.now())
          .on('postgres_changes', {
            event: 'INSERT',
            schema: 'public',
            table: 'orcamentos',
            filter: `user_id=eq.${userId}`,
          }, (evt) => {
            const row = evt.new as Record<string, unknown>
            // as cortinas deste pedido também disparam INSERT — o aviso é o das persianas (n8n)
            if (cortinaIds.includes(String(row.id))) return
            if (String(row.cliente ?? '').toLowerCase() === clienteNome.toLowerCase()) {
              const msg = isWhatsapp
                ? `Orçamento de ${clienteNome} enviado via WhatsApp ✓`
                : `Orçamento de ${clienteNome} calculado ✓`
              toast('success', msg, { duration: 8000, acao: verPedido(String(row.pedido_id ?? row.id)) })
              supabase.removeChannel(ch)
              notifyChannelRef.current = null
            }
          })
          .subscribe()

        notifyChannelRef.current = ch
        // Auto-cleanup após 10 minutos se o n8n demorar demais
        notifyTimeoutRef.current = setTimeout(() => {
          supabase.removeChannel(ch)
          notifyChannelRef.current = null
        }, 600000)
      }
    } catch (err) {
      console.error('[TabCotacao] submit error:', err)
      const msg = err instanceof Error ? err.message : 'Erro ao enviar. Tente novamente.'
      toast('error', msg, { duration: 9000 })
    } finally {
      setIsLoading(false)
    }
  }

  const falta = validate()
  const sec1Done = !!(responsavel && form.cliente.trim())
  const temCortina = ambientes.some(a => a.tipo === 'cortina')

  const resumo = (
    <ResumoOrcamento
      porAmbiente={preco.porAmbiente} total={preco.total} falta={falta}
      enviando={isLoading} enviado={isSuccess} formId={FORM_ID} aoCorrigir={corrigir}
    >
      {resetCountdown !== null && <ResetBanner countdown={resetCountdown} onCancel={cancelReset} />}
    </ResumoOrcamento>
  )

  return (
    <>
      {(catalogoLoading || catalogoError) && (
        <div className="mb-3">
          {catalogoLoading && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />Carregando catálogo…
            </p>
          )}
          {catalogoError && (
            <button type="button" onClick={() => catalogoRefetch()}
              className="flex items-center gap-1.5 rounded-full border border-destructive/30 bg-destructive/5 px-3 py-1.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10">
              <AlertCircle className="h-3 w-3" aria-hidden="true" />Erro no catálogo. Tentar novamente<RefreshCw className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* pb: abaixo de xl a barra fixa do total cobre o fim da página */}
      <form id={FORM_ID} onSubmit={handleSubmit} noValidate className="pb-24 xl:pb-0">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-5">

          {/* ── LEFT COLUMN ── */}
          <div className="space-y-5">

            {/* SEÇÃO 1: Cliente */}
            <section>
              <SectionHeader step="1" icon={<User className="h-3.5 w-3.5" />} title="Cliente" done={sec1Done} />
              <div className={cn(cartao, 'mt-3 p-4 sm:p-5')}>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className={rotulo}>Cliente <Req /></label>
                    <input
                      type="text" required value={form.cliente}
                      onChange={e => setField('cliente', e.target.value)}
                      className={campo} placeholder="Nome do cliente" autoComplete="off"
                    />
                  </div>
                  <div>
                    <label className={rotulo}>WhatsApp do cliente</label>
                    <input
                      type="tel" inputMode="tel" value={form.telefone}
                      onChange={e => setField('telefone', e.target.value)}
                      className={campo} placeholder="(17) 99999-9999" autoComplete="off"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-1">
                    <label className={rotulo}>Responsável <Req /></label>
                    <CustomSelect value={responsavel} options={responsaveis}
                      onChange={v => setForm(f => ({ ...f, responsavel: v, responsavelManual: true }))} />
                  </div>
                </div>
                {historicoCliente && (
                  <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-primary">
                    <History className="h-3 w-3 shrink-0" aria-hidden="true" />
                    Cliente conhecido: {resumoHistorico(historicoCliente)}
                  </p>
                )}
                <p className="mt-2 text-[11px] text-foreground/65">
                  O WhatsApp é opcional. Com ele dá pra cobrar a resposta na lista de Pedidos.
                </p>
                <Interruptor className="mt-3" ligado={form.whatsapp} onChange={v => setField('whatsapp', v)}
                  detalhe={form.whatsapp && temCortina
                    ? 'A mensagem leva só as persianas. As cortinas ficam gravadas no pedido.'
                    : undefined}>
                  Enviar pelo WhatsApp
                </Interruptor>
              </div>
            </section>

            {/* SEÇÃO 2: Ambientes */}
            <section>
              <SectionHeader
                step="2" icon={<Home className="h-3.5 w-3.5" />} title="Ambientes"
                done={ambientes.length > 0 && ambientes.every(ambienteFilled)}
              />

              <div className="mt-3 space-y-3">
                {ambientes.map((a, ambienteIndex) => {
                  const isFilled = ambienteFilled(a)
                  const isCollapsed = a.collapsed && isFilled
                  const isLast = ambienteIndex === ambientes.length - 1
                  const refProp = isLast ? { ref: newAmbienteRef } : {}
                  const linha = preco.porAmbiente.find(r => r.id === a.id)
                  const sub = linha ? subtotalAmbiente(linha) : null
                  const calculando = !!linha?.linhas.some(l => l.calculando)
                  const titulo = a.ambiente || (ambientes.length > 1 ? `Ambiente ${ambienteIndex + 1}` : 'Ambiente')

                  return (
                    <div key={a.id} {...refProp} className={cartao}>
                      {/* Ambiente header */}
                      <div className={cn(
                        'flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5',
                        !isCollapsed && 'border-b border-border/60',
                      )}>
                        <button
                          type="button"
                          onClick={() => toggleCollapse(a.id)}
                          disabled={!isFilled}
                          aria-expanded={!isCollapsed}
                          className="flex min-w-[9rem] flex-1 items-center gap-2.5 text-left disabled:cursor-default"
                        >
                          <span className={cn(
                            'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition-colors',
                            isFilled ? 'bg-emerald-500 text-white' : 'bg-foreground/10 text-foreground/65',
                          )}>
                            {isFilled ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : ambienteIndex + 1}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-foreground">{titulo}</span>
                            {isCollapsed && linha && (
                              <span className="block truncate text-xs text-muted-foreground">
                                {linha.linhas.map(l => l.descricao).join(' · ')}
                              </span>
                            )}
                          </span>
                        </button>

                        <span className={cn(
                          'shrink-0 text-sm tabular-nums',
                          sub != null && !calculando ? 'font-display font-bold text-foreground' : 'text-muted-foreground',
                        )}>
                          {calculando ? 'calculando…' : sub != null ? brl(sub) : null}
                        </span>

                        <SeletorTipoAmbiente tipo={a.tipo} onChange={t => pedirTipo(a, t)} />

                        <div className="flex shrink-0 items-center gap-1">
                          {isFilled && (
                            <button
                              type="button"
                              onClick={() => toggleCollapse(a.id)}
                              className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
                              title={isCollapsed ? 'Expandir' : 'Recolher'}
                              aria-label={isCollapsed ? `Expandir ${titulo}` : `Recolher ${titulo}`}
                            >
                              <ChevronDown className={cn('h-4 w-4 transition-transform duration-200', !isCollapsed && 'rotate-180')} />
                            </button>
                          )}
                          {ambientes.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeAmbiente(a.id)}
                              className="rounded-lg p-1.5 text-foreground/40 transition-colors duration-150 hover:bg-destructive/10 hover:text-destructive touch-manipulation"
                              title="Remover ambiente"
                              aria-label={`Remover ${titulo}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Conteúdo do ambiente */}
                      {!isCollapsed && (
                        <div className="space-y-5 p-4 sm:p-5 animate-in fade-in-0 slide-in-from-top-1 duration-200">
                          <div>
                            <label className={rotulo}>Nome do ambiente <span className="font-normal normal-case tracking-normal">(opcional)</span></label>
                            <input
                              type="text" value={a.ambiente}
                              onChange={e => mudarAmbiente(a.id, x => ({ ...x, ambiente: e.target.value }))}
                              className={campo}
                              placeholder="Sala, Quarto, Escritório…"
                              list="sugestoes-ambiente"
                            />
                          </div>

                          {a.tipo === 'persiana' ? (
                            <>
                              {a.persianas.map((p, persianaIndex) => (
                                <div key={p.id} ref={el => { newPersianaRefs.current[p.id] = el }}
                                  className={cn(persianaIndex > 0 && 'border-t border-dashed border-border/60 pt-5')}>
                                  <CamposPersiana
                                    p={p} indice={persianaIndex} total={a.persianas.length}
                                    modelos={modelos} tecidosDoModelo={tecidosPorModelo[p.modelo] ?? []}
                                    catalogoCarregando={catalogoLoading}
                                    promo={p.tecido ? promoPorTecido.get(normTecido(p.tecido)) : undefined}
                                    opcoesEconomico={opcoesEconomico}
                                    aoMudar={(k, v) => setPersianaField(a.id, p.id, k, v)}
                                    aoMudarModelo={m => setPersianaModelo(a.id, p.id, m)}
                                    aoMudarMedida={(mid, k, v) => setMedidaField(a.id, p.id, mid, k, v)}
                                    aoAdicionarMedida={() => addMedida(a.id, p.id)}
                                    aoRemoverMedida={mid => removeMedida(a.id, p.id, mid)}
                                    aoRemover={() => removePersiana(a.id, p.id)}
                                    aoCopiarAnterior={persianaIndex > 0 ? () => {
                                      const prev = a.persianas[persianaIndex - 1]
                                      mudarPersiana(a.id, p.id, pp => ({ ...pp, modelo: prev.modelo, tecido: prev.tecido, cor_ferragem: prev.cor_ferragem, acabamento: prev.acabamento }))
                                    } : undefined}
                                  />
                                </div>
                              ))}
                              <BotaoAdicionar tamanho="md" onClick={() => addPersiana(a.id)}>
                                Adicionar persiana (modelo diferente)
                              </BotaoAdicionar>
                            </>
                          ) : (
                            <>
                              {a.cortinas.map((c, cortinaIndex) => (
                                <div key={c.id} className={cn(cortinaIndex > 0 && 'border-t border-dashed border-border/60 pt-5')}>
                                  <CamposCortina
                                    c={c} indice={cortinaIndex} total={a.cortinas.length}
                                    tecidos={opcoesTecidoCortina} forros={opcoesForroCortina} carregando={!tecidosCortina}
                                    aoMudar={patch => mudarCortina(a.id, c.id, patch)}
                                    aoRemover={() => mudarAmbiente(a.id, x => ({ ...x, cortinas: x.cortinas.filter(y => y.id !== c.id) }))}
                                    aoDuplicar={() => mudarAmbiente(a.id, x => ({
                                      ...x, cortinas: [...x.cortinas, { ...c, id: nextIdRef.current++, medidas: [novaMedidaCortina()] }],
                                    }))}
                                  />
                                </div>
                              ))}
                              <BotaoAdicionar tamanho="md"
                                onClick={() => mudarAmbiente(a.id, x => ({ ...x, cortinas: [...x.cortinas, newCortina(nextIdRef)] }))}>
                                Adicionar cortina neste ambiente
                              </BotaoAdicionar>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}

                {/* Datalist sugestões */}
                <datalist id="sugestoes-ambiente">
                  {SUGESTOES_AMBIENTE.map(s => <option key={s} value={s} />)}
                </datalist>

                <BotaoAdicionar tamanho="md" className="rounded-xl py-3.5" onClick={addAmbiente}>
                  Adicionar ambiente
                </BotaoAdicionar>
              </div>
            </section>
          </div>

          {/* ── RIGHT COLUMN: o resumo (xl+). Abaixo disso ele mora na barra fixa ── */}
          <aside className="hidden h-fit xl:sticky xl:top-24 xl:block">
            <div className={cn(cartao, 'p-5')}>{resumo}</div>
          </aside>
        </div>
      </form>

      <BarraResumoMobile total={preco.total} falta={falta} enviando={isLoading} enviado={isSuccess} formId={FORM_ID}>
        {resumo}
      </BarraResumoMobile>

      <Confirmar
        aberto={trocaPendente != null}
        titulo={trocaPendente?.tipo === 'cortina' ? 'Trocar para cortina?' : 'Trocar para persiana?'}
        rotuloConfirmar="Trocar"
        aoConfirmar={() => { if (trocaPendente) aplicarTipo(trocaPendente.ambienteId, trocaPendente.tipo); setTrocaPendente(null) }}
        aoFechar={() => setTrocaPendente(null)}
      >
        O que já foi preenchido neste ambiente será apagado. Um ambiente é de persiana ou de cortina, não dos dois.
      </Confirmar>

      <Toaster toasts={toasts} onDismiss={dismiss} />
    </>
  )
}

/* ─── Sub-components ─────────────────────────────────────── */

/** a mensagem que a edge function devolveu no corpo, quando houver */
async function detalheDoErro(fnError: { message: string }): Promise<string> {
  try {
    const ctx = (fnError as { context?: Response }).context
    if (ctx) { const j = await ctx.json(); return j?.error ?? fnError.message }
  } catch { /* noop */ }
  return fnError.message
}

function ResetBanner({ countdown, onCancel }: { countdown: number; onCancel: () => void }) {
  return (
    <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2">
      <span className="text-xs text-emerald-700 dark:text-emerald-400">
        Formulário será limpo em <strong>{countdown}s</strong>…
      </span>
      <button type="button" onClick={onCancel} className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 underline underline-offset-2 hover:opacity-70 transition-opacity">
        Cancelar
      </button>
    </div>
  )
}
