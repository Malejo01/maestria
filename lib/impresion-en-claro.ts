/**
 * LS376 · La hoja siempre sale con los colores del modo claro. El navegador no imprime el fondo, así que en modo
 * oscuro (texto claro sobre un fondo oscuro que no sale) quedaba una hoja en blanco con letras casi invisibles.
 * Antes de imprimir (`beforeprint`: botón «Imprimir» o Ctrl+P) se pone `data-theme="claro"` en <html>; al terminar
 * (`afterprint`) vuelve al modo que había. Los colores salen de los tokens: no hay ningún valor acá.
 */
export function instalarImpresionEnClaro(ventana: Window): () => void {
  const html = ventana.document.documentElement
  let anterior: string | undefined
  let cambiado = false

  const antes = () => {
    if (html.dataset.theme && html.dataset.theme !== 'claro') {
      anterior = html.dataset.theme
      cambiado = true
      html.dataset.theme = 'claro'
    }
  }
  const despues = () => {
    if (cambiado && anterior !== undefined) html.dataset.theme = anterior
    cambiado = false
    anterior = undefined
  }

  ventana.addEventListener('beforeprint', antes)
  ventana.addEventListener('afterprint', despues)
  return () => {
    ventana.removeEventListener('beforeprint', antes)
    ventana.removeEventListener('afterprint', despues)
  }
}
