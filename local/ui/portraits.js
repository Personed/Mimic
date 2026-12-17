import { inject, onUnmounted, reactive } from 'vue'

// Only request portraits that actually scroll into view. Missing icons leave
// the text controls usable, even if a patch reorganizes the client's assets.
export function portraits(kind) {
  const { request, demo } = inject('mimic')
  const collection = kind === 'collection'
  const icons = reactive({})
  const pending = new Set()
  let timer, disposed = false, active = false
  async function flush() {
    timer = null
    if (disposed || active || !pending.size) return
    active = true
    const ids = [...pending].slice(0,collection ? 2 : 8)
    const result = await request(collection ? 'collectionArt' : 'portraits', {kind,ids}).catch(() => ({}))
    for (const id of ids) {
      icons[id] = result[id] || null
      pending.delete(id)
    }
    active = false
    if (!disposed && pending.size) timer = setTimeout(flush, collection ? 260 : 500)
  }
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue
      observer.unobserve(target)
      const id = Number(target.dataset.icon)
      if (!(id in icons)) pending.add(id)
    }
    if (!active && !timer && pending.size) timer = setTimeout(flush, 70)
  })
  function observe(el, id) {
    if (!el || demo.value || !Number.isSafeInteger(id) || id in icons || pending.has(id)) return
    el.dataset.icon = String(id)
    observer.observe(el)
  }
  onUnmounted(() => {
    disposed = true
    observer.disconnect()
    clearTimeout(timer)
  })
  return { icons, observe }
}
