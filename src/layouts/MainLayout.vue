<template>
  <q-layout view="hHh lpR fFf">

    <!-- HEADER -->
    <q-header class="header-modern">
      <q-toolbar class="header-toolbar">

        <!-- Logo -->
        <div class="header-brand row items-center no-wrap" :class="{ 'brand--on': marcaPronta }">
          <span class="brand-logo-wrap q-mr-md">
            <img src="/logo.ico" class="brand-logo" alt="CGB Energia" />
          </span>
          <div class="brand-word gt-xs" role="img" aria-label="CGB Energia">
            <div class="brand-letras" aria-hidden="true">
              <span class="brand-cgb"><span v-for="(c, i) in 'CGB'" :key="'c' + i" :style="{ '--i': i }">{{ c }}</span></span>
              <span class="brand-energia"><span v-for="(c, i) in 'ENERGIA'" :key="'e' + i" :style="{ '--i': i + 3 }">{{ c }}</span></span>
            </div>
            <span class="brand-line" aria-hidden="true"><i class="brand-spark" /></span>
          </div>
        </div>

        <q-space />

        <!-- Nav desktop -->
        <nav class="header-nav row items-center gt-sm">
          <template v-for="item in navVisiveis" :key="item.to">
            <router-link :to="item.to" custom v-slot="{ isExactActive, navigate }">
              <button class="nav-btn" :class="{ 'nav-btn--active': isExactActive }" @click="navigate">
                <span class="nav-btn-inner">
                  <q-icon :name="item.icon" size="16px" />
                  <span>{{ item.label }}</span>
                </span>
                <span v-if="isExactActive" class="nav-indicator" />
              </button>
            </router-link>
          </template>
        </nav>

        <!-- Usuário logado -->
        <div class="user-info gt-xs q-ml-md row items-center no-wrap" style="gap:8px">
          <div class="user-avatar">
            {{ userInitial }}
          </div>
          <div class="column no-wrap gt-sm">
            <span class="user-email">{{ auth.user?.email?.split('@')[0] }}</span>
            <span class="user-role" :class="roleClass">{{ roleLabel }}</span>
          </div>
        </div>

        <!-- Logout -->
        <q-btn flat round dense icon="logout" color="white" class="q-ml-sm btn-sair" size="sm" @click="logout">
          <q-tooltip>Sair</q-tooltip>
        </q-btn>

        <!-- Dark toggle -->
        <div class="theme-toggle q-ml-sm" @click="toggleDark" title="Alternar tema">
          <div class="toggle-track" :class="{ 'toggle-track--dark': isDark }">
            <q-icon name="light_mode" size="12px" class="toggle-icon toggle-icon--light" />
            <div class="toggle-thumb" :class="{ 'toggle-thumb--dark': isDark }" />
            <q-icon name="dark_mode" size="12px" class="toggle-icon toggle-icon--dark" />
          </div>
        </div>

        <!-- Hamburger mobile -->
        <q-btn flat round dense icon="menu" color="white" class="lt-md q-ml-sm" @click="drawer = !drawer" />
      </q-toolbar>
    </q-header>

    <!-- Drawer mobile -->
    <q-drawer v-model="drawer" side="right" overlay behavior="mobile"
      :width="220" class="drawer-modern">
      <div class="q-pa-md">
        <div class="text-caption text-weight-bold q-mb-md" style="color:var(--text-muted);letter-spacing:0.1em;text-transform:uppercase">Menu</div>
        <q-list>
          <q-item
            v-for="item in navVisiveis" :key="item.to"
            :to="item.to"
            :exact="item.to === '/'"
            clickable v-ripple
            active-class="drawer-item--active"
            class="drawer-item rounded-borders q-mb-xs"
            @click="drawer = false"
          >
            <q-item-section avatar>
              <q-icon :name="item.icon" size="20px" />
            </q-item-section>
            <q-item-section>{{ item.label }}</q-item-section>
          </q-item>
        </q-list>
      </div>
    </q-drawer>

    <q-page-container>
      <router-view />
    </q-page-container>

  </q-layout>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useQuasar } from 'quasar'
import { useRouter } from 'vue-router'
import { useAuthStore } from 'stores/auth'

const $q = useQuasar()
const router = useRouter()
const auth = useAuthStore()
const isDark = computed(() => $q.dark.isActive)
const drawer = ref(false)

// A animação da marca só começa quando a fonte já carregou e a página terminou de montar:
// assim não há troca de fonte no meio do movimento nem disputa com o carregamento dos dados
const marcaPronta = ref(false)
onMounted(() => {
  const iniciar = () => { marcaPronta.value = true }
  const fontes = document.fonts
    ? Promise.all([fontes_('800 19px Unbounded'), fontes_('300 19px Unbounded')])
    : Promise.resolve()
  // Fonte carregada + dois quadros de folga; o relógio garante que a marca nunca fique invisível
  Promise.race([fontes, new Promise(r => setTimeout(r, 1500))])
    .then(() => requestAnimationFrame(() => requestAnimationFrame(iniciar)))
  setTimeout(iniciar, 2500)
})
function fontes_ (descricao) { return document.fonts.load(descricao).catch(() => {}) }

const userInitial = computed(() => {
  const e = auth.user?.email ?? ''
  return e.charAt(0).toUpperCase()
})

const roleLabel = computed(() => {
  const map = { superadmin: 'Superadmin', admin: 'Admin', editor: 'Editor', viewer: 'Visualizador' }
  return map[auth.role] ?? auth.role
})

const roleClass = computed(() => {
  if (auth.role === 'superadmin') return 'role--super'
  if (auth.role === 'admin') return 'role--admin'
  return 'role--viewer'
})

function toggleDark () { $q.dark.toggle() }
async function logout () {
  await auth.signOut()
  router.push('/login')
}

const navItems = [
  { to: '/dashboard', label: 'Dashboard',   icon: 'dashboard' },
  { to: '/',          label: 'Apontamento', icon: 'assignment' },
  { to: '/historico', label: 'Histórico',   icon: 'history' },
  { to: '/notas',     label: 'Notas',       icon: 'table_chart', superadmin: true },
  { to: '/programacao', label: 'Programação', icon: 'event_note' },
  { to: '/usuarios',  label: 'Usuários',    icon: 'group', owner: true }
]

// Notas: superadmin. Usuários: somente o dono (12690)
const navVisiveis = computed(() => navItems.filter(i =>
  (!i.superadmin || auth.isSuperadmin) && (!i.owner || auth.isOwner)
))
</script>

<style scoped>
/* ── Header ── */
.header-modern {
  background: linear-gradient(180deg, #0d1c34 0%, #0a1628 100%);
  border-bottom: 1px solid rgba(255,255,255,0.07);
  box-shadow: 0 1px 0 rgba(255,202,40,0.10), 0 8px 28px rgba(5,12,26,0.35);
}
.header-toolbar {
  padding: 0 16px;
  min-height: 58px;
}
@media (min-width: 600px) { .header-toolbar { padding: 0 24px; } }

/* ── Marca ── */
.brand-logo {
  display: block; flex-shrink: 0;
  height: 36px; width: auto; object-fit: contain;
}
/* Halo que acende uma vez na entrada, como um disjuntor sendo ligado */
.brand-logo-wrap { position: relative; display: flex; flex-shrink: 0; }
.brand-logo-wrap::after {
  content: ''; position: absolute; inset: -6px; border-radius: 50%; pointer-events: none;
  background: radial-gradient(circle, rgba(255,202,40,0.38) 0%, rgba(255,202,40,0) 68%);
  opacity: 0; will-change: transform, opacity;
}
.brand--on .brand-logo-wrap::after { animation: brand-halo 1.6s cubic-bezier(0.16, 1, 0.3, 1) both; }

.brand-word { display: flex; flex-direction: column; gap: 6px; }
.brand-letras {
  display: flex; align-items: baseline; gap: 0.55em;
  font-family: 'Unbounded', 'Segoe UI', system-ui, sans-serif;
  font-size: 19px; line-height: 1; white-space: nowrap;
}
.brand-cgb { font-weight: 800; color: #fff; letter-spacing: 0.04em; }
.brand-energia { font-weight: 300; color: #ffca28; letter-spacing: 0.2em; }
.brand-letras span > span {
  display: inline-block; opacity: 0; transform: translate3d(0, 40%, 0);
  will-change: transform, opacity;
}
.brand--on .brand-letras span > span {
  animation: brand-letra 0.7s cubic-bezier(0.16, 1, 0.3, 1) both;
  animation-delay: calc(var(--i) * 45ms);
}

/* Fio de energia: uma faísca atravessa a linha de tempos em tempos */
.brand-line {
  position: relative; display: block; height: 2px; overflow: hidden; contain: paint;
  background: rgba(255,202,40,0.16);
}
/* Só transform é animado (roda na GPU); o brilho é um degradê estático, sem sombra recalculada a cada quadro */
.brand-spark {
  position: absolute; top: 0; left: 0; width: 34%; height: 100%;
  background: linear-gradient(90deg, rgba(255,202,40,0), rgba(255,202,40,0.9) 62%, #fff4c7);
  transform: translate3d(-110%, 0, 0); will-change: transform;
}
.brand--on .brand-spark { animation: brand-faisca 4.2s linear 0.9s infinite; }
.brand--on:hover .brand-spark { animation-duration: 1.8s; }

@keyframes brand-letra {
  from { opacity: 0; transform: translate3d(0, 40%, 0); }
  to   { opacity: 1; transform: translate3d(0, 0, 0); }
}
@keyframes brand-faisca {
  0%   { transform: translate3d(-110%, 0, 0); animation-timing-function: cubic-bezier(0.55, 0, 0.25, 1); }
  42%  { transform: translate3d(300%, 0, 0); }
  100% { transform: translate3d(300%, 0, 0); }
}
@keyframes brand-halo {
  0%   { opacity: 0; transform: scale(0.7); }
  35%  { opacity: 1; transform: scale(1.1); }
  100% { opacity: 0; transform: scale(1.3); }
}
@media (prefers-reduced-motion: reduce) {
  .brand-letras span > span { animation: none !important; opacity: 1; transform: none; will-change: auto; }
  .brand-spark { animation: none !important; transform: none; width: 100%; opacity: 0.55; will-change: auto; }
  .brand-logo-wrap::after { animation: none !important; }
}

/* ── Nav desktop ── */
.header-nav { gap: 4px; }
.nav-btn {
  position: relative;
  display: inline-flex; flex-direction: column; align-items: center;
  padding: 9px 14px;
  border: none; border-radius: 10px; background: transparent;
  color: rgba(255,255,255,0.64);
  font-family: inherit; font-size: 12.5px; font-weight: 500;
  cursor: pointer; transition: color 0.2s, background 0.2s; outline: none; letter-spacing: 0.2px;
}
.nav-btn-inner { display: flex; align-items: center; gap: 6px; }
.nav-btn:hover { color: #fff; background: rgba(255,255,255,0.07); }
.nav-btn:focus-visible { box-shadow: 0 0 0 2px rgba(255,202,40,0.7); }
.nav-btn--active { color: #fff; font-weight: 700; background: rgba(255,255,255,0.06); }
.nav-indicator {
  position: absolute; bottom: -8px; left: 22%; width: 56%; height: 3px;
  border-radius: 3px 3px 0 0;
  background: linear-gradient(90deg, #ffca28, #ff8f00);
  box-shadow: 0 0 8px rgba(255,160,0,0.55);
}

/* ── Sair ── */
.btn-sair { opacity: 0.7; transition: opacity 0.2s; }
.btn-sair:hover, .btn-sair:focus-visible { opacity: 1; }

/* ── Toggle ── */
.theme-toggle { cursor: pointer; user-select: none; }
.toggle-track {
  position: relative; width: 50px; height: 26px; border-radius: 99px;
  background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.15);
  display: flex; align-items: center; padding: 0 5px; justify-content: space-between;
  transition: background 0.3s;
}
.toggle-track--dark { background: rgba(88,166,255,0.18); border-color: rgba(88,166,255,0.3); }
.toggle-icon { z-index: 1; transition: opacity 0.2s; }
.toggle-icon--light { color: #ffca28; opacity: 1; }
.toggle-icon--dark  { color: #90caf9; opacity: 0.4; }
.toggle-track--dark .toggle-icon--light { opacity: 0.4; }
.toggle-track--dark .toggle-icon--dark  { opacity: 1; }
.toggle-thumb {
  position: absolute; top: 2px; left: 2px;
  width: 20px; height: 20px; border-radius: 50%;
  background: #ffca28; box-shadow: 0 2px 6px rgba(0,0,0,0.3);
  transition: left 0.25s cubic-bezier(.4,0,.2,1), background 0.3s;
}
.toggle-thumb--dark { left: calc(100% - 22px); background: #90caf9; }

/* ── Usuário ── */
.user-info { cursor: default; }
.user-avatar {
  width: 32px; height: 32px; border-radius: 50%;
  background: linear-gradient(135deg, #1565c0, #1976d2);
  border: 2px solid rgba(255,255,255,0.2);
  display: flex; align-items: center; justify-content: center;
  font-size: 13px; font-weight: 700; color: #fff;
  flex-shrink: 0;
}
.user-email { font-size: 12px; font-weight: 600; color: rgba(255,255,255,0.85); line-height: 1.2; }
.user-role  { font-size: 9px; letter-spacing: .08em; text-transform: uppercase; font-weight: 700; line-height: 1; }
.role--super  { color: #ffca28; }
.role--admin  { color: #80cbc4; }
.role--viewer { color: rgba(255,255,255,0.6); }

/* ── Drawer mobile ── */
.drawer-modern { background: var(--bg-card) !important; }
.drawer-item { border-radius: 8px !important; color: var(--text-secondary) !important; }
.drawer-item--active { background: var(--accent-light) !important; color: var(--accent) !important; font-weight: 700 !important; }
</style>
