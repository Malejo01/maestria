/**
 * LS381 · Una subida de archivo se lee con `req.formData()`, que junta el pedido ENTERO en memoria antes de que la ruta
 * pueda mirar `file.size`. El tamaño que el pedido declara (`Content-Length`) se mira antes: si ya excede el tope del
 * archivo más lo que ocupa el resto del formulario, se corta con 413 sin leer nada. (Un pedido sin `Content-Length`, en
 * partes, sigue el camino de siempre: lo frena el límite de la plataforma y el chequeo de `file.size` de cada ruta.)
 */
export const MARGEN_DEL_FORMULARIO_BYTES = 512 * 1024

export function pedidoDeclaraMasDe(req: Request, topeDelArchivoBytes: number): boolean {
  const declarado = Number(req.headers.get('content-length'))
  return Number.isFinite(declarado) && declarado > topeDelArchivoBytes + MARGEN_DEL_FORMULARIO_BYTES
}
