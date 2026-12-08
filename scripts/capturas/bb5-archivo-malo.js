/**
 * Para `ANTES=` de scripts/capturas.mjs, parado en /teacher/banco/traer: pone un archivo que no sirve
 * (una planilla) en el selector, para fotografiar el aviso pegado al campo y la nota de la materia.
 */
;(async () => {
  const entrada = document.querySelector('input[type=file]')
  const dt = new DataTransfer()
  dt.items.add(new File(['x'], 'planilla-de-notas.xlsx'))
  entrada.files = dt.files
  entrada.dispatchEvent(new Event('change', { bubbles: true }))
  await new Promise((r) => setTimeout(r, 500))
})()
