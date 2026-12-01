import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { supabase, fetchAll } from 'boot/supabase'
import * as XLSX from 'xlsx'

const CACHE_KEY = 'cgb_notas_cache'
// Só entram no sistema as notas da equipe STC/GERE ou sem programação definida
const PROGRAMACOES_ACEITAS = new Set(['', 'EQUIPE STC/GERE'])

export const useNotasStore = defineStore('notas', () => {
  const notas      = ref([])
  const loading    = ref(false)
  const atualizadoEm = ref(null)   // horário da última carga bem-sucedida das notas
  const importando = ref(false)

  // Inicializa do cache (garante offline no campo)
  try {
    const c = localStorage.getItem(CACHE_KEY)
    if (c) notas.value = JSON.parse(c)
  } catch {}

  const VALID_STATUSES = new Set(['pendente', 'em_andamento', 'aguardando_etapa2', 'baixar_medidor', 'concluido', 'expurgo', 'sem_acesso'])

  // Notas que receberam ao menos um registro de campo pelo PWA
  const notasViaPwa = ref(new Set())
  // Por nota: equipe que iniciou no PWA, data do primeiro e do último registro
  const campoInicio = ref(new Map())
  // Notas com Etapa 2 salva como rascunho ("continuar depois")
  const notasComRascunho = ref(new Set())
  // Notas com Etapa 2 concluída pelo app da Equipe 2 (PWA)
  const notasEtapa2Pwa = ref(new Set())
  // Imprevistos em aberto reportados pelo PWA, agrupados por nota (mais recente primeiro)
  const imprevistosAbertos = ref(new Map())

  async function carregarImprevistos () {
    const { data } = await fetchAll(() => supabase
      .from('campo_imprevistos')
      .select('*')
      .eq('resolvido', false)
      .order('created_at', { ascending: false })
      .order('id'))
    const mapa = new Map()
    for (const i of (data || [])) {
      if (!mapa.has(i.nota)) mapa.set(i.nota, [])
      mapa.get(i.nota).push(i)
    }
    imprevistosAbertos.value = mapa
  }

  async function resolverImprevistos (ids) {
    const { error } = await supabase
      .from('campo_imprevistos')
      .update({ resolvido: true, resolvido_em: new Date().toISOString() })
      .in('id', ids)
    if (!error) await carregarImprevistos()
    return { error }
  }

  async function carregarEtapa2Pwa () {
    const consulta = colunas => fetchAll(() => supabase
      .from('apontamentos')
      .select(colunas)
      .eq('rascunho', false)
      .order('id'))
    let { data, error } = await consulta('nota, origem, fotos_servico')
    // Banco ainda sem a coluna "origem" (equipe2.sql não rodado): a conclusão pelo app sempre exige foto do serviço
    if (error) ({ data, error } = await consulta('nota, fotos_servico'))
    if (error || !data) return
    notasEtapa2Pwa.value = new Set(data
      .filter(a => a.origem !== undefined ? a.origem === 'pwa' : (a.fotos_servico || []).length > 0)
      .map(a => a.nota))
  }

  async function fetchNotas () {
    loading.value = true
    carregarImprevistos()
    carregarEtapa2Pwa()
    const [{ data, error }, { data: regs }, { data: rascunhos }] = await Promise.all([
      fetchAll(() => supabase
        .from('notas_servico')
        .select('*')
        .eq('ativo', true)
        .order('nota')),
      fetchAll(() => supabase
        .from('campo_registros')
        .select('nota, equipe, created_at')
        .order('created_at')
        .order('id')),
      fetchAll(() => supabase
        .from('apontamentos')
        .select('nota')
        .eq('rascunho', true)
        .order('id'))
    ])
    if (regs) {
      notasViaPwa.value = new Set(regs.map(r => r.nota))
      const info = new Map()
      for (const r of regs) {
        const atual = info.get(r.nota)
        if (!atual) info.set(r.nota, { equipe: r.equipe || '', inicio: r.created_at, ultimo: r.created_at })
        else atual.ultimo = r.created_at
      }
      campoInicio.value = info
    }
    if (rascunhos) notasComRascunho.value = new Set(rascunhos.map(r => r.nota))
    if (!error && data) {
      // Corrige status inválidos no banco (valores legados como 'ligar_campo')
      const invalidos = data.filter(n => !VALID_STATUSES.has(n.status))
      if (invalidos.length) {
        await supabase
          .from('notas_servico')
          .update({ status: 'pendente' })
          .in('nota', invalidos.map(n => n.nota))
        invalidos.forEach(n => { n.status = 'pendente' })
      }
      notas.value = data
      atualizadoEm.value = new Date()
      localStorage.setItem(CACHE_KEY, JSON.stringify(data))
    }
    loading.value = false
    return { error }
  }

  // A mesclagem com o que já existe no sistema é feita no banco (função importar_notas),
  // numa única transação: status nunca regridem e notas com trabalho em andamento não são desativadas.
  function lerCoordenada (v) {
    if (v === '' || v == null) return null
    const n = typeof v === 'number' ? v : Number(String(v).trim().replace(',', '.'))
    return Number.isFinite(n) && n !== 0 ? n : null
  }

  async function importarXlsx (file, { origem = 'upload', exigirBaseBi = false, forcar = false } = {}) {
    importando.value = true
    try {
      const buf = await file.arrayBuffer()
      const wb  = XLSX.read(buf)

      if (exigirBaseBi && !wb.SheetNames.includes('BASE BI')) {
        return { error: new Error('A planilha não tem a aba "BASE BI". Nada foi alterado.'), count: 0 }
      }

      // Planilha BASE BI tem cabeçalho na linha 2 e dados a partir da linha 3
      const sheetName = wb.SheetNames.includes('BASE BI') ? 'BASE BI' : wb.SheetNames[0]
      const ws = wb.Sheets[sheetName]

      let records

      if (sheetName === 'BASE BI') {
        const raw = XLSX.utils.sheet_to_json(ws, { defval: '', header: 1 })
        const cab = raw[1] // linha 2 = cabeçalho real
        const dados = raw.slice(2).map(row => {
          const obj = {}
          cab.forEach((col, i) => { if (col) obj[String(col).trim()] = row[i] ?? '' })
          return obj
        })

        const porNota2 = {}

        // Detecta colunas por busca flexível
        const normCol2 = s => String(s).toUpperCase().replace(/[\s_\-\.]+/g, '')
        const cols2 = dados[0] ? Object.keys(dados[0]) : []
        const colProjSap  = cols2.find(c => normCol2(c).includes('PROJETOINFOSAP') || normCol2(c) === 'PROJETOSAP') || ''
        const colLig      = cols2.find(c => normCol2(c).includes('LIGADOEMCAMPO')) || ''
        const colBx       = cols2.find(c => normCol2(c).includes('BAIXADO')) || ''
        const colPoste2    = cols2.find(c => normCol2(c) === 'POSTE' || normCol2(c) === 'POSTES' || normCol2(c) === 'POSTESINSTALADOS') || ''
        const colRetorno2  = cols2.find(c => normCol2(c) === 'RETORNO') || ''
        const colStatusCcs2 = cols2.find(c => normCol2(c) === 'STATUSCCS' || normCol2(c).includes('STATUSCCS')) || ''

        for (const r of dados) {
          const nota = String(r['NOTA'] || '').trim()
          if (!nota || isNaN(Number(nota))) continue
          if (!PROGRAMACOES_ACEITAS.has(String(r['PROGRAMAÇÃO'] ?? '').trim().toUpperCase())) continue

          const retorno2   = String(colRetorno2   ? (r[colRetorno2]   ?? '') : '').trim().toUpperCase()
          const projetoSap = String(colProjSap    ? (r[colProjSap]    ?? '') : '').trim()
          const ligado     = String(colLig        ? (r[colLig]        ?? '') : '').trim().toUpperCase() === 'SIM'
          const baixado    = String(colBx         ? (r[colBx]         ?? '') : '').trim().toUpperCase() === 'SIM'
          const statusCcs2 = String(colStatusCcs2 ? (r[colStatusCcs2] ?? '') : '').trim().toUpperCase()
          const postesVal  = colPoste2 ? Number(r[colPoste2] || 0) : 0

          let statusPlanilha
          if      (retorno2 === 'EXPURGO')    statusPlanilha = 'expurgo'
          else if (retorno2 === 'SEM ACESSO') statusPlanilha = 'sem_acesso'
          else if (statusCcs2 === 'FINL')     statusPlanilha = 'concluido'
          else if (ligado  && baixado)        statusPlanilha = 'concluido'
          else if (ligado  && !baixado)       statusPlanilha = 'aguardando_etapa2'
          else                                statusPlanilha = 'pendente'

          if (!porNota2[nota]) {
            porNota2[nota] = {
              nota,
              projeto_info_sap:  projetoSap,
              base:              String(r['BASE']      || '').trim(),
              pep:               String(r['PEP']       || '').trim(),
              municipio:         String(r['MUNICIPIO'] || '').trim(),
              postes:            postesVal || 1,
              qtd_clientes:      0,
              clientes_planilha: [],
              status_planilha:   statusPlanilha,
              latitude:          lerCoordenada(r['LATITUDE']),
              longitude:         lerCoordenada(r['LONGITUDE'])
            }
          } else if (porNota2[nota].latitude == null) {
            porNota2[nota].latitude  = lerCoordenada(r['LATITUDE'])
            porNota2[nota].longitude = lerCoordenada(r['LONGITUDE'])
          }

          const nome   = String(r['NOME_CLIENTE']   || '').trim()
          const conta  = String(r['CONTA_CONTRATO'] || '').trim()
          const end    = String(r['ENDERECO']       || '').trim()
          const bairro = String(r['BAIRRO']         || '').trim()
          if (nome) {
            const jaExiste = porNota2[nota].clientes_planilha.some(c => c.conta_contrato === conta && c.nome === nome)
            if (!jaExiste) {
              porNota2[nota].clientes_planilha.push({ nome, conta_contrato: conta, endereco: end, bairro })
              porNota2[nota].qtd_clientes++
            }
          }
        }

        records = Object.values(porNota2)
      } else {
        // Formato template simples: BASE, PEP, NOTA, POSTES, QTD_CLIENTES
        const rows = XLSX.utils.sheet_to_json(ws, { defval: '' })

        function col (row, ...nomes) {
          const keys = Object.keys(row)
          for (const n of nomes) {
            const k = keys.find(k => k.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') === n.toUpperCase().replace(/[^A-Z0-9]/g, ''))
            if (k !== undefined) return row[k]
          }
          return ''
        }

        records = rows.map(r => ({
          base:         String(col(r, 'BASE') || '').trim(),
          pep:          String(col(r, 'PEP') || '').trim(),
          nota:         String(col(r, 'NOTA') || '').trim(),
          postes:       Number(col(r, 'POSTES') || 0),
          qtd_clientes: Number(col(r, 'QTDCLIENTES', 'QTD_CLIENTES') || 0)
        })).filter(r => r.nota?.trim())
      }

      if (!records.length) {
        return { error: new Error('Nenhuma nota encontrada na planilha.'), count: 0 }
      }

      // Só a planilha completa (BASE BI) pode desativar notas ausentes
      const { data: relatorio, error } = await supabase.rpc('importar_notas', {
        p_registros: records,
        p_desativar_ausentes: sheetName === 'BASE BI',
        p_forcar: forcar,
        p_origem: origem
      })

      if (error) {
        const m = error.message?.match(/DESATIVACAO_EM_MASSA:(\d+):(\d+)/)
        if (m) return { error: null, bloqueio: { desativar: Number(m[1]), ativas: Number(m[2]) }, count: records.length }
        return { error, count: 0 }
      }

      await fetchNotas()
      return { error: null, relatorio, count: records.length }
    } catch (e) {
      return { error: e, count: 0 }
    } finally {
      importando.value = false
    }
  }

  const notasOptions = computed(() =>
    notas.value.map(n => ({
      value: n.nota,
      label: `${n.nota}  •  ${n.base}`,
      sublabel: `PEP ${n.pep}  |  ${n.postes} postes`,
      nota: n
    }))
  )

  function getNota (notaCode) {
    return notas.value.find(n => n.nota === notaCode)
  }

  async function atualizarStatus (nota, status) {
    const { error } = await supabase
      .from('notas_servico')
      .update({ status })
      .eq('nota', nota)
    if (!error) {
      const item = notas.value.find(n => n.nota === nota)
      if (item) item.status = status
      localStorage.setItem(CACHE_KEY, JSON.stringify(notas.value))
    }
    return { error }
  }

  // Remove o trabalho feito na ferramenta e devolve as notas para "Não Iniciado"
  async function apagarNotas (lista, { destino = 'pendente' } = {}) {
    const marcar = destino !== 'pendente'
    const { data: aps, error: e1 } = await supabase.from('apontamentos').select('id').in('nota', lista)
    if (e1) return { error: e1 }
    const ids = (aps || []).map(a => a.id)
    if (ids.length) {
      const { error: e2 } = await supabase.from('clientes').delete().in('apontamento_id', ids)
      if (e2) return { error: e2 }
      const { error: e3 } = await supabase.from('apontamentos').delete().in('id', ids)
      if (e3) return { error: e3 }
    }
    const { error: e4 } = await supabase.from('campo_registros').delete().in('nota', lista)
    if (e4) return { error: e4 }

    const apagada_em = marcar ? new Date().toISOString() : null
    const { error } = await supabase
      .from('notas_servico')
      .update({ status: destino, apagada: marcar, apagada_em })
      .in('nota', lista)
    if (error) return { error }

    const set = new Set(lista)
    notas.value.forEach(n => { if (set.has(n.nota)) Object.assign(n, { status: destino, apagada: marcar, apagada_em }) })
    notasViaPwa.value = new Set([...notasViaPwa.value].filter(n => !set.has(n)))
    notasComRascunho.value = new Set([...notasComRascunho.value].filter(n => !set.has(n)))
    campoInicio.value = new Map([...campoInicio.value].filter(([n]) => !set.has(n)))
    return { error: null }
  }

  async function removerMarcaApagada (lista) {
    const { error } = await supabase
      .from('notas_servico')
      .update({ apagada: false, apagada_em: null })
      .in('nota', lista)
    if (!error) {
      const set = new Set(lista)
      notas.value.forEach(n => { if (set.has(n.nota)) Object.assign(n, { apagada: false, apagada_em: null }) })
    }
    return { error }
  }

  async function buscarRegistrosCampo (nota) {
    const { data } = await supabase
      .from('campo_registros')
      .select('id, nota, pg_numero, equipe, created_at, foto_url, fotos_extras')
      .eq('nota', nota)
      .order('created_at', { ascending: true })
    return data ?? []
  }

  return { notas, notasViaPwa, notasEtapa2Pwa, campoInicio, notasComRascunho, imprevistosAbertos, resolverImprevistos, loading, atualizadoEm, importando, fetchNotas, importarXlsx, notasOptions, getNota, atualizarStatus, buscarRegistrosCampo, apagarNotas, removerMarcaApagada }
})
