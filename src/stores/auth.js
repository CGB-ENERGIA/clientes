import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { supabase } from 'boot/supabase'

// Único que gerencia usuários e permissões (matrícula 12690 no portal)
const OWNER_EMAIL = 'italo.fontes@cgbengenharia.com.br'
const OWNER_MATRICULA = '12690'

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null)
  const profile = ref(null)
  const loading = ref(false)

  const isOwner = computed(() =>
    user.value?.app_metadata?.portal_matricula === OWNER_MATRICULA ||
    user.value?.email?.toLowerCase() === OWNER_EMAIL
  )

  // Projeto Supabase compartilhado com o EME: lê só o papel do Clientes
  const portalRole = computed(() => user.value?.app_metadata?.portal_roles?.clientes ?? null)

  // Prioridade: dono > papel do portal > perfil local. Perfil local sem admin vira editor.
  const role = computed(() => {
    if (isOwner.value) return 'superadmin'
    if (['viewer', 'editor', 'admin'].includes(portalRole.value)) return portalRole.value
    const local = profile.value?.role
    return local === 'superadmin' || local === 'admin' ? local : 'editor'
  })
  const isSuperadmin = computed(() => role.value === 'superadmin')
  const isAdmin = computed(() => ['superadmin', 'admin'].includes(role.value))
  const isEditor = computed(() => isAdmin.value || role.value === 'editor')

  /** nivel: 'editor' ou 'admin' */
  function pode (nivel) {
    return nivel === 'admin' ? isAdmin.value : isEditor.value
  }

  async function fetchProfile (uid) {
    const { data } = await supabase
      .from('profiles')
      .select('id, email, role')
      .eq('id', uid)
      .single()
    profile.value = data ?? null
  }

  async function init () {
    const { data } = await supabase.auth.getSession()
    user.value = data.session?.user ?? null
    if (user.value) await fetchProfile(user.value.id)

    supabase.auth.onAuthStateChange(async (_event, session) => {
      user.value = session?.user ?? null
      if (user.value) await fetchProfile(user.value.id)
      else profile.value = null
    })
  }

  async function signIn (email, password) {
    loading.value = true
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (!error) {
      user.value = data.user
      await fetchProfile(data.user.id)
    }
    loading.value = false
    return { error }
  }

  async function signOut () {
    await supabase.auth.signOut()
    user.value = null
    profile.value = null
  }

  return { user, profile, role, isOwner, isSuperadmin, isAdmin, isEditor, pode, loading, init, signIn, signOut }
})
