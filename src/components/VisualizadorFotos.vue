<template>
  <q-dialog :model-value="modelValue" maximized transition-show="fade" transition-hide="fade" @update:model-value="v => emit('update:modelValue', v)" @show="focar">
    <div ref="raiz" class="vf" tabindex="-1" @keydown="teclado">

      <!-- Barra superior -->
      <header class="vf-topo">
        <div class="vf-titulo">
          <span>{{ titulo }}</span>
          <small v-if="fotos.length > 1">{{ legendaAtual ? legendaAtual + ' · ' : '' }}{{ indiceAtual + 1 }} de {{ fotos.length }}</small>
          <small v-else-if="legendaAtual">{{ legendaAtual }}</small>
        </div>
        <div class="vf-ferr">
          <button type="button" class="vf-bt" aria-label="Diminuir zoom" :disabled="escala <= MIN" @click="zoomBotao(1 / 1.4)"><q-icon name="zoom_out" size="22px" /></button>
          <button type="button" class="vf-zoom" aria-label="Ajustar à tela" @click="resetar">{{ Math.round(escala * 100) }}%</button>
          <button type="button" class="vf-bt" aria-label="Aumentar zoom" :disabled="escala >= MAX" @click="zoomBotao(1.4)"><q-icon name="zoom_in" size="22px" /></button>
          <span class="vf-sep" />
          <button type="button" class="vf-bt" aria-label="Girar foto" @click="girar"><q-icon name="rotate_right" size="22px" /></button>
          <button type="button" class="vf-bt" aria-label="Baixar esta foto" @click="baixar"><q-icon name="download" size="22px" /></button>
          <span class="vf-sep" />
          <button type="button" class="vf-bt" aria-label="Fechar" @click="emit('update:modelValue', false)"><q-icon name="close" size="24px" /></button>
        </div>
      </header>

      <!-- Área da foto: roda do mouse/pinça aproxima, arrastar move, duplo clique alterna o zoom -->
      <div
        ref="palco"
        class="vf-palco"
        :class="{ 'vf-palco--zoom': escala > 1, 'vf-palco--arrastando': arrastando }"
        @wheel.prevent="roda"
        @pointerdown="apertar"
        @pointermove="mover"
        @pointerup="soltar"
        @pointercancel="soltar"
        @pointerleave="soltar"
        @dblclick="duplo"
      >
        <img
          v-if="urlAtual"
          :key="urlAtual"
          :src="urlAtual"
          class="vf-img"
          :style="{ transform: `translate(${tx}px, ${ty}px) scale(${escala}) rotate(${rotacao}deg)` }"
          :alt="titulo"
          draggable="false"
        />
        <button v-if="fotos.length > 1" type="button" class="vf-nav vf-nav--esq" aria-label="Foto anterior" :disabled="indiceAtual === 0" @click.stop="ir(-1)">
          <q-icon name="chevron_left" size="34px" />
        </button>
        <button v-if="fotos.length > 1" type="button" class="vf-nav vf-nav--dir" aria-label="Próxima foto" :disabled="indiceAtual >= fotos.length - 1" @click.stop="ir(1)">
          <q-icon name="chevron_right" size="34px" />
        </button>
        <div class="vf-dica">Role para aproximar · arraste para mover · duplo clique para ampliar</div>
      </div>

      <!-- Miniaturas -->
      <div v-if="fotos.length > 1" class="vf-minis">
        <button
          v-for="(u, i) in fotos" :key="u + i" type="button"
          class="vf-mini" :class="{ 'vf-mini--on': i === indiceAtual }" :aria-label="`Foto ${i + 1}`"
          @click="irPara(i)"
        >
          <img :src="u" alt="" />
        </button>
      </div>
    </div>
  </q-dialog>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  fotos: { type: Array, default: () => [] },
  indice: { type: Number, default: 0 },
  titulo: { type: String, default: 'Fotos' },
  legendas: { type: Array, default: () => [] }
})
const emit = defineEmits(['update:modelValue', 'update:indice'])

const MIN = 1
const MAX = 8
const raiz = ref(null)
const palco = ref(null)
const indiceAtual = ref(0)
const escala = ref(1)
const tx = ref(0)
const ty = ref(0)
const rotacao = ref(0)
const arrastando = ref(false)

const urlAtual = computed(() => props.fotos[indiceAtual.value])
const legendaAtual = computed(() => props.legendas[indiceAtual.value] || '')

watch(() => [props.modelValue, props.indice], () => {
  if (props.modelValue) { indiceAtual.value = Math.min(props.indice, Math.max(props.fotos.length - 1, 0)); resetar(); rotacao.value = 0 }
})

function focar () { nextTick(() => raiz.value?.focus()) }
function resetar () { escala.value = 1; tx.value = 0; ty.value = 0 }

// Aproxima mantendo parado o ponto que está sob o cursor (ou o centro, pelos botões)
function zoomEm (fator, cx, cy) {
  const nova = Math.min(MAX, Math.max(MIN, escala.value * fator))
  if (nova === escala.value) return
  const r = palco.value.getBoundingClientRect()
  const px = (cx ?? r.left + r.width / 2) - (r.left + r.width / 2)
  const py = (cy ?? r.top + r.height / 2) - (r.top + r.height / 2)
  const k = nova / escala.value
  tx.value = px - (px - tx.value) * k
  ty.value = py - (py - ty.value) * k
  escala.value = nova
  if (nova === 1) { tx.value = 0; ty.value = 0 }
}
function zoomBotao (f) { zoomEm(f) }
function roda (e) { zoomEm(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY) }
function duplo (e) { escala.value > 1 ? resetar() : zoomEm(2.5, e.clientX, e.clientY) }
function girar () { rotacao.value = (rotacao.value + 90) % 360; resetar() }

// Arrastar (1 dedo/mouse) e pinça (2 dedos)
const ponteiros = new Map()
let ultimo = null
let distInicial = 0
let escalaInicial = 1
function apertar (e) {
  if (e.target.closest('button')) return
  palco.value.setPointerCapture?.(e.pointerId)
  ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (ponteiros.size === 2) {
    const [a, b] = [...ponteiros.values()]
    distInicial = Math.hypot(a.x - b.x, a.y - b.y)
    escalaInicial = escala.value
  } else {
    ultimo = { x: e.clientX, y: e.clientY }
    arrastando.value = escala.value > 1
  }
}
function mover (e) {
  if (!ponteiros.has(e.pointerId)) return
  ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (ponteiros.size === 2) {
    const [a, b] = [...ponteiros.values()]
    const d = Math.hypot(a.x - b.x, a.y - b.y)
    if (distInicial) zoomEm((escalaInicial * d / distInicial) / escala.value, (a.x + b.x) / 2, (a.y + b.y) / 2)
    return
  }
  if (escala.value > 1 && ultimo) {
    tx.value += e.clientX - ultimo.x
    ty.value += e.clientY - ultimo.y
    ultimo = { x: e.clientX, y: e.clientY }
  }
}
function soltar (e) {
  ponteiros.delete(e.pointerId)
  if (ponteiros.size < 2) distInicial = 0
  if (!ponteiros.size) { arrastando.value = false; ultimo = null }
}

function irPara (i) {
  indiceAtual.value = i
  emit('update:indice', i)
  resetar(); rotacao.value = 0
}
function ir (d) {
  const i = indiceAtual.value + d
  if (i >= 0 && i < props.fotos.length) irPara(i)
}

function teclado (e) {
  if (e.key === 'ArrowLeft') ir(-1)
  else if (e.key === 'ArrowRight') ir(1)
  else if (e.key === '+' || e.key === '=') zoomEm(1.4)
  else if (e.key === '-') zoomEm(1 / 1.4)
  else if (e.key === '0') resetar()
  else return
  e.preventDefault()
}

async function baixar () {
  const url = urlAtual.value
  if (!url) return
  try {
    const blob = await (await fetch(url)).blob()
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    const ext = (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg')
    a.download = `${(props.titulo || 'foto').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_')}_${indiceAtual.value + 1}.${ext}`
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  } catch {
    window.open(url, '_blank', 'noopener')
  }
}
</script>

<style scoped>
.vf { position: relative; display: flex; flex-direction: column; width: 100vw; height: 100dvh; background: rgba(5, 10, 20, 0.97); color: #fff; outline: none; user-select: none; }
.vf-topo { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 16px; flex-shrink: 0; flex-wrap: wrap; }
.vf-titulo { display: flex; flex-direction: column; min-width: 0; }
.vf-titulo span { font-size: 15px; font-weight: 800; }
.vf-titulo small { font-size: 12.5px; color: rgba(255,255,255,0.72); font-variant-numeric: tabular-nums; }
.vf-ferr { display: flex; align-items: center; gap: 4px; padding: 4px; border-radius: 14px; background: rgba(255,255,255,0.08); }
.vf-bt { width: 40px; height: 40px; display: grid; place-items: center; border: 0; border-radius: 10px; background: transparent; color: #fff; cursor: pointer; }
.vf-bt:hover:not(:disabled) { background: rgba(255,255,255,0.12); }
.vf-bt:disabled { opacity: 0.35; cursor: default; }
.vf-bt:focus-visible, .vf-zoom:focus-visible, .vf-nav:focus-visible, .vf-mini:focus-visible { outline: 2px solid #ffca28; outline-offset: 2px; }
.vf-zoom { min-width: 62px; height: 40px; border: 0; border-radius: 10px; background: transparent; color: #fff; font: inherit; font-size: 13px; font-weight: 800; font-variant-numeric: tabular-nums; cursor: pointer; }
.vf-zoom:hover { background: rgba(255,255,255,0.12); }
.vf-sep { width: 1px; height: 24px; background: rgba(255,255,255,0.16); margin: 0 4px; }

.vf-palco { position: relative; flex: 1; min-height: 0; display: grid; place-items: center; overflow: hidden; touch-action: none; cursor: zoom-in; }
.vf-palco--zoom { cursor: grab; }
.vf-palco--arrastando { cursor: grabbing; }
/* A foto ocupa toda a área e se ajusta inteira (contain); o zoom é aplicado sobre essa área */
.vf-img { position: absolute; inset: 12px; width: calc(100% - 24px); height: calc(100% - 24px); object-fit: contain; transform-origin: center center; will-change: transform; transition: transform 0.12s ease-out; pointer-events: none; }
.vf-palco--arrastando .vf-img { transition: none; }

.vf-nav { position: absolute; top: 50%; transform: translateY(-50%); width: 52px; height: 52px; display: grid; place-items: center; border: 0; border-radius: 50%; background: rgba(255,255,255,0.12); color: #fff; cursor: pointer; }
.vf-nav:hover:not(:disabled) { background: rgba(255,255,255,0.22); }
.vf-nav:disabled { opacity: 0.25; cursor: default; }
.vf-nav--esq { left: 16px; }
.vf-nav--dir { right: 16px; }
.vf-dica { position: absolute; bottom: 12px; left: 50%; transform: translateX(-50%); padding: 6px 12px; border-radius: 999px; background: rgba(0,0,0,0.55); font-size: 12px; color: rgba(255,255,255,0.85); white-space: nowrap; pointer-events: none; animation: vf-some 0.5s ease 3s forwards; }
@keyframes vf-some { to { opacity: 0; } }

.vf-minis { display: flex; gap: 8px; justify-content: center; padding: 10px 16px 14px; overflow-x: auto; flex-shrink: 0; }
.vf-mini { flex-shrink: 0; width: 64px; height: 64px; padding: 0; border: 2px solid transparent; border-radius: 10px; overflow: hidden; background: rgba(255,255,255,0.06); cursor: pointer; opacity: 0.6; transition: opacity 0.2s, border-color 0.2s; }
.vf-mini img { width: 100%; height: 100%; object-fit: cover; display: block; }
.vf-mini:hover { opacity: 0.9; }
.vf-mini--on { border-color: #ffca28; opacity: 1; }
@media (max-width: 600px) { .vf-dica { display: none; } .vf-nav { width: 44px; height: 44px; } }
@media (prefers-reduced-motion: reduce) { .vf-img, .vf-mini { transition: none; } }
</style>
