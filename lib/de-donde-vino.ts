import { normalizarRef, normalizarUtm } from '@/lib/origen'

/**
 * Lo que una página de anuncio (/profes, /alumnos) pasa al link del ingreso: `origen`, `ref` y las UTM, ya limpios. El proxy
 * ya los guardó en la cookie en la primera visita; repetirlos en la URL es por si la cookie no se pudo escribir.
 */
export function copiarDeDondeVino(params: URLSearchParams | null | undefined, destino: URLSearchParams): void {
  // El canal se pasa tal cual si tiene forma de canal (`meta`, `ig`…): quien lo valida contra la lista es el middleware.
  const origen = params?.get('origen')?.trim().toLowerCase() ?? ''
  if (/^[a-z]{2,12}$/.test(origen)) destino.set('origen', origen)
  const ref = params ? normalizarRef(params.get('ref')) : null
  if (ref) destino.set('ref', ref)
  for (const clave of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']) {
    const valor = normalizarUtm(params?.get(clave))
    if (valor) destino.set(clave, valor)
  }
}
