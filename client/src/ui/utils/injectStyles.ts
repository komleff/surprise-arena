// Утилита инъекции CSS-стилей в DOM
// Переиспользована из slime-arena

const injected = new Set<string>()

export function injectStyles(id: string, css: string): void {
  if (injected.has(id)) return
  injected.add(id)

  const style = document.createElement('style')
  style.id = `injected-${id}`
  style.textContent = css
  document.head.appendChild(style)
}
