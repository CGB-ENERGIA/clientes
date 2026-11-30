import { supabase } from 'boot/supabase'

// Listas de material salvas no aparelho sem internet ficam marcadas como pendentes.
// Esta função envia todas as pendentes (de qualquer nota), para nada se perder
// mesmo que a equipe não volte a abrir aquela nota.
export async function enviarMateriaisPendentes () {
  if (!navigator.onLine) return
  let chaves = []
  try { chaves = Object.keys(localStorage).filter(k => k.startsWith('cgb_materiais_')) } catch { return }
  for (const chave of chaves) {
    let dado
    try { dado = JSON.parse(localStorage.getItem(chave) || 'null') } catch { continue }
    if (!dado?.pendente) continue
    const [, , etapa, ...resto] = chave.split('_')
    const nota = resto.join('_')
    const itens = (dado.itens || [])
      .map(it => ({ material: String(it.material || '').trim().toUpperCase(), quantidade: Number(String(it.quantidade).replace(',', '.')) }))
      .filter(it => it.material && it.quantidade > 0)
    const { error } = await supabase.rpc('materiais_salvar', { p_nota: nota, p_etapa: etapa, p_equipe: dado.equipe || null, p_itens: itens })
    if (!error) {
      dado.pendente = false
      try { localStorage.setItem(chave, JSON.stringify(dado)) } catch { /* sem espaço */ }
    }
  }
}
