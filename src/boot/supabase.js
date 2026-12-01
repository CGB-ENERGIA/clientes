import { boot } from 'quasar/wrappers'
import { createClient } from '@supabase/supabase-js'

// detectSessionInUrl desligado: o roteador usa o hash (#/rota) e leria #access_token como rota.
// A sessão vinda do portal (SSO) é tratada no boot abaixo, antes do roteador.
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
  { auth: { detectSessionInUrl: false } }
)

// O PostgREST do Supabase devolve no máximo 1000 linhas por requisição.
// `buildQuery` deve retornar uma query nova e com ordenação estável.
export async function fetchAll (buildQuery, pageSize = 1000) {
  const rows = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await buildQuery().range(from, from + pageSize - 1)
    if (error) return { data: null, error }
    rows.push(...data)
    if (data.length < pageSize) return { data: rows, error: null }
  }
}

export default boot(async () => {
  const hash = window.location.hash
  if (!hash.includes('access_token=')) return
  const params = new URLSearchParams(hash.replace(/^#\/?/, ''))
  const access_token = params.get('access_token')
  const refresh_token = params.get('refresh_token')
  if (access_token && refresh_token) {
    await supabase.auth.setSession({ access_token, refresh_token }).catch(() => {})
  }
  window.history.replaceState(null, '', window.location.pathname + window.location.search + '#/')
})
