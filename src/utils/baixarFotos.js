import JSZip from 'jszip'

// Nome de arquivo seguro: sem acento, barra ou espaço
const limpar = (t) => String(t ?? '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^A-Za-z0-9._-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '')
  .slice(0, 60) || 'sem_nome'

function extensao (url, tipo) {
  const doTipo = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic' }[tipo]
  if (doTipo) return doTipo
  const m = String(url).split('?')[0].match(/\.([a-z0-9]{3,4})$/i)
  return m ? m[1].toLowerCase() : 'jpg'
}

/**
 * Baixa as fotos indicadas num único .zip.
 * itens: [{ url, pasta, nome }] — o nome não leva extensão (vem do tipo do arquivo).
 * Devolve { ok, falhas } com a quantidade de fotos que entraram e as que não puderam ser baixadas.
 */
export async function baixarFotosZip (itens, nomeZip, aoProgredir) {
  const zip = new JSZip()
  const usados = new Set()
  let ok = 0
  let falhas = 0

  for (let i = 0; i < itens.length; i++) {
    const it = itens[i]
    aoProgredir?.(i + 1, itens.length)
    try {
      const r = await fetch(it.url)
      if (!r.ok) throw new Error(String(r.status))
      const blob = await r.blob()
      const base = `${limpar(it.pasta)}/${limpar(it.nome)}`
      let caminho = `${base}.${extensao(it.url, blob.type)}`
      for (let n = 2; usados.has(caminho); n++) caminho = `${base}_${n}.${extensao(it.url, blob.type)}`
      usados.add(caminho)
      zip.file(caminho, blob)
      ok++
    } catch {
      falhas++
    }
  }

  if (ok) {
    const conteudo = await zip.generateAsync({ type: 'blob' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(conteudo)
    link.download = `${limpar(nomeZip)}.zip`
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 10000)
  }
  return { ok, falhas }
}
