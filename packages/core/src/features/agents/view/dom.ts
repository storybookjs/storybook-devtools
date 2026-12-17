/** Creates an element with text content, which is never parsed as HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

export function button(className: string, label: string, onClick: () => void): HTMLButtonElement {
  const node = el('button', className, label)
  node.type = 'button'
  node.addEventListener('click', onClick)
  return node
}

export function iconButton(icon: string, label: string, onClick: () => void): HTMLButtonElement {
  const node = button('act-btn', '', onClick)
  node.innerHTML = icon
  node.title = label
  node.setAttribute('aria-label', label)
  return node
}
