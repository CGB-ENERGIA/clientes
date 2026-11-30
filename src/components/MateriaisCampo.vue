<template>
  <div class="mat" :class="{ 'mat--aberto': aberto }">
    <button type="button" class="mat-cab" :aria-expanded="aberto" @click="aberto = !aberto">
      <q-icon name="inventory_2" size="20px" class="mat-cab-ico" />
      <span class="mat-cab-txt">
        <span class="mat-titulo">Material aplicado</span>
        <span class="mat-resumo">{{ usados }} {{ usados === 1 ? 'item' : 'itens' }} · <span :class="'mat-st mat-st--' + estado">{{ textoEstado }}</span></span>
      </span>
      <q-icon name="expand_more" size="22px" class="mat-seta" />
    </button>

    <div v-if="aberto" class="mat-corpo">
      <div v-if="carregando" class="mat-aviso"><q-spinner size="18px" /> Carregando lista…</div>
      <template v-else>
        <div class="mat-cols" aria-hidden="true"><span>Qtd.</span><span>Material</span></div>

        <div v-for="(it, i) in itens" :key="it.chave" class="mat-linha" :class="{ 'mat-linha--zero': !(Number(it.quantidade) > 0) }">
          <div class="mat-qtd">
            <button type="button" class="mat-passo" aria-label="Diminuir quantidade" @click="passo(it, -1)">−</button>
            <input
              v-model="it.quantidade"
              class="mat-qtd-input" inputmode="decimal" aria-label="Quantidade"
              @focus="$event.target.select()" @blur="normalizarQtd(it)"
            />
            <button type="button" class="mat-passo" aria-label="Aumentar quantidade" @click="passo(it, 1)">+</button>
          </div>
          <textarea
            v-model="it.material" v-maiuscula rows="2"
            class="mat-nome" placeholder="Nome do material" aria-label="Material"
            :ref="el => { if (el) campos[it.chave] = el }"
            @keydown.enter.prevent
          />
          <button type="button" class="mat-x" aria-label="Remover material" @click="remover(i)">
            <q-icon name="close" size="18px" />
          </button>
        </div>

        <button type="button" class="mat-add" @click="adicionar">
          <q-icon name="add" size="18px" /> Adicionar material
        </button>
        <div class="mat-rodape">
          <span>Quantidade 0 = não usado (não é enviado).</span>
          <button type="button" class="mat-link" @click="restaurar">Restaurar lista padrão</button>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useQuasar } from 'quasar'
import { supabase } from 'boot/supabase'
import { vMaiuscula } from 'src/utils/maiuscula'

const props = defineProps({
  nota: { type: String, required: true },
  etapa: { type: String, required: true },   // 'equipe1' | 'equipe2'
  equipe: { type: String, default: '' }
})

const $q = useQuasar()

// Lista padrão da obra (quantidades sugeridas; a equipe ajusta)
const PADRAO = [
  [4, 'POSTES DE FIBRA'],
  [100, 'METROS DE CABO 4PLEX'],
  [1, 'ASTE DE ATERRAMENTO + FIO E CONECTOR'],
  [2, 'PARAFUSO OLHAL'],
  [1, 'PORCA OLHAL'],
  [2, 'ISOLADORES TIPO ROLDANA'],
  [1, 'ESTRIBO'],
  [3, 'ABRAÇADEIRAS'],
  [3, 'MANILHA SAPATILHA'],
  [1, 'MEDIDOR MONOFÁSICO'],
  [3, 'TERMINAL ILHÓS'],
  [2, 'SELO CINZA'],
  [1, 'PADRÃO COMPLETO DE 7 METROS'],
  [11, 'ALÇAS'],
  [27, 'METROS DE CABO 2PLEX'],
  [6, 'PERFURANTES'],
  [1, 'AMPACTINHO CN13']
]

let seq = 0
const novoItem = (quantidade = 1, material = '') => ({ chave: `m${Date.now()}-${seq++}`, quantidade, material })
const listaPadrao = () => PADRAO.map(([q, m]) => novoItem(q, m))

const itens = ref([])
const aberto = ref(false)
const carregando = ref(false)
const estado = ref('salvo')        // salvo | salvando | pendente | erro | novo
const campos = {}

const chaveLocal = computed(() => `cgb_materiais_${props.etapa}_${props.nota}`)
const usados = computed(() => itens.value.filter(it => it.material.trim() && Number(it.quantidade) > 0).length)
const textoEstado = computed(() => ({
  salvo: 'salvo',
  salvando: 'salvando…',
  pendente: 'sem internet, salvo no aparelho',
  erro: 'não foi possível enviar',
  novo: 'ainda não enviado'
}[estado.value]))

function paraEnvio () {
  return itens.value
    .map(it => ({ material: it.material.trim().toUpperCase(), quantidade: Number(String(it.quantidade).replace(',', '.')) }))
    .filter(it => it.material && it.quantidade > 0)
}

function guardarLocal (pendente) {
  try {
    localStorage.setItem(chaveLocal.value, JSON.stringify({
      itens: itens.value.map(({ material, quantidade }) => ({ material, quantidade })),
      equipe: props.equipe || null,
      pendente
    }))
  } catch { /* armazenamento cheio ou bloqueado */ }
}

async function carregar () {
  carregando.value = true
  let local = null
  try { local = JSON.parse(localStorage.getItem(chaveLocal.value) || 'null') } catch { local = null }

  if (local?.itens?.length) {
    itens.value = local.itens.map(it => novoItem(it.quantidade, it.material))
    estado.value = local.pendente ? 'pendente' : 'salvo'
  } else {
    const { data } = await supabase.rpc('materiais_carregar', { p_nota: props.nota })
    const servidor = data?.[props.etapa]?.itens
    if (servidor?.length) {
      itens.value = servidor.map(it => novoItem(it.quantidade, it.material))
      estado.value = 'salvo'
    } else {
      itens.value = listaPadrao()
      estado.value = 'novo'
    }
  }
  carregando.value = false
  if (estado.value === 'pendente') enviar()
}

let timer = null
let carregado = false
watch(itens, () => {
  if (!carregado) return
  guardarLocal(true)
  estado.value = navigator.onLine ? 'salvando' : 'pendente'
  clearTimeout(timer)
  timer = setTimeout(enviar, 1200)
}, { deep: true })

async function enviar () {
  clearTimeout(timer)
  if (!navigator.onLine) { estado.value = 'pendente'; return false }
  estado.value = 'salvando'
  const { error } = await supabase.rpc('materiais_salvar', {
    p_nota: props.nota, p_etapa: props.etapa, p_equipe: props.equipe || null, p_itens: paraEnvio()
  })
  if (error) {
    estado.value = /fetch|network/i.test(error.message || '') ? 'pendente' : 'erro'
    return false
  }
  guardarLocal(false)
  estado.value = 'salvo'
  return true
}

// Chamado pela tela ao concluir: envia na hora o que estiver pendente
async function salvarAgora () {
  // 'novo' = lista padrão intocada: não registra material que a equipe não confirmou
  if (estado.value === 'salvo' || estado.value === 'novo') return true
  return enviar()
}
defineExpose({ salvarAgora })

function normalizarQtd (it) {
  const n = Number(String(it.quantidade).replace(',', '.'))
  it.quantidade = Number.isFinite(n) && n >= 0 ? n : 0
}
function passo (it, d) {
  const n = Number(String(it.quantidade).replace(',', '.')) || 0
  it.quantidade = Math.max(0, Math.round((n + d) * 100) / 100)
}
async function adicionar () {
  const it = novoItem(1, '')
  itens.value.push(it)
  await nextTick()
  campos[it.chave]?.focus()
}
function remover (i) { itens.value.splice(i, 1) }
function restaurar () {
  $q.dialog({
    title: 'Restaurar lista padrão',
    message: 'Os materiais e quantidades desta nota voltam para a lista padrão. Continuar?',
    cancel: { label: 'Cancelar', flat: true },
    ok: { label: 'Restaurar', unelevated: true, color: 'primary' }
  }).onOk(() => { itens.value = listaPadrao() })
}

const aoVoltarInternet = () => { if (estado.value === 'pendente' || estado.value === 'erro') enviar() }

onMounted(async () => {
  await carregar()
  await nextTick()
  carregado = true
  window.addEventListener('online', aoVoltarInternet)
})
onBeforeUnmount(() => {
  window.removeEventListener('online', aoVoltarInternet)
  if (estado.value === 'salvando' || estado.value === 'pendente') enviar()
})
watch(() => props.nota, async () => { carregado = false; await carregar(); await nextTick(); carregado = true })
</script>

<style scoped>
.mat { background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.1); border-radius: 16px; color: #fff; overflow: hidden; }
.mat-cab {
  width: 100%; display: flex; align-items: center; gap: 12px; padding: 14px; border: 0; background: transparent;
  color: inherit; font: inherit; text-align: left; cursor: pointer;
}
.mat-cab:focus-visible { outline: 2px solid #64b5f6; outline-offset: -2px; border-radius: 16px; }
.mat-cab-ico { color: #ffca28; flex-shrink: 0; }
.mat-cab-txt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.mat-titulo { font-size: 15px; font-weight: 800; }
.mat-resumo { font-size: 12.5px; color: rgba(255,255,255,0.7); }
.mat-st--salvo { color: #a5d6a7; }
.mat-st--salvando { color: #90caf9; }
.mat-st--pendente, .mat-st--novo { color: #ffca28; }
.mat-st--erro { color: #ef9a9a; }
.mat-seta { color: rgba(255,255,255,0.6); transition: transform 0.2s; }
.mat--aberto .mat-seta { transform: rotate(180deg); }

.mat-corpo { display: flex; flex-direction: column; gap: 8px; padding: 0 14px 14px; }
.mat-aviso { display: flex; align-items: center; gap: 8px; color: rgba(255,255,255,0.7); font-size: 13px; padding: 8px 0; }
.mat-cols { display: grid; grid-template-columns: 104px 1fr 32px; gap: 8px; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: rgba(255,255,255,0.6); padding: 0 2px; }
.mat-linha { display: grid; grid-template-columns: 104px 1fr 32px; gap: 8px; align-items: center; }
.mat-linha--zero .mat-nome, .mat-linha--zero .mat-qtd-input { color: rgba(255,255,255,0.45); }

.mat-qtd { display: grid; grid-template-columns: 30px 1fr 30px; align-items: center; height: 44px; border: 1.5px solid rgba(255,255,255,0.12); border-radius: 12px; background: rgba(255,255,255,0.05); overflow: hidden; }
.mat-passo { height: 100%; border: 0; background: transparent; color: #90caf9; font: inherit; font-size: 20px; font-weight: 700; cursor: pointer; }
.mat-passo:active { background: rgba(255,255,255,0.08); }
.mat-qtd-input { width: 100%; min-width: 0; border: 0; background: transparent; color: #fff; font: inherit; font-size: 15px; font-weight: 800; text-align: center; outline: none; font-variant-numeric: tabular-nums; }
.mat-qtd:focus-within, .mat-nome:focus { border-color: #1976d2; }
.mat-nome { width: 100%; min-width: 0; box-sizing: border-box; min-height: 44px; padding: 11px 12px; resize: none; field-sizing: content; line-height: 1.3; display: block; border: 1.5px solid rgba(255,255,255,0.12); border-radius: 12px; background: rgba(255,255,255,0.05); color: #fff; font: inherit; font-size: 13.5px; font-weight: 600; outline: none; }
.mat-nome::placeholder { color: rgba(255,255,255,0.45); }
.mat-x { width: 32px; height: 36px; border: 0; border-radius: 10px; background: transparent; color: #ef9a9a; cursor: pointer; display: grid; place-items: center; }
.mat-x:active { background: rgba(239,154,154,0.12); }

.mat-add {
  display: flex; align-items: center; justify-content: center; gap: 8px; height: 46px; margin-top: 4px;
  border: 1.5px dashed rgba(144,202,249,0.5); border-radius: 12px; background: rgba(100,181,246,0.08);
  color: #90caf9; font: inherit; font-size: 14px; font-weight: 700; cursor: pointer;
}
.mat-rodape { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 12px; color: rgba(255,255,255,0.6); padding-top: 2px; }
.mat-link { border: 0; background: none; color: #90caf9; font: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer; padding: 4px 0; }
@media (prefers-reduced-motion: reduce) { .mat-seta { transition: none; } }
</style>
