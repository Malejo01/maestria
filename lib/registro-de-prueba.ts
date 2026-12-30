/**
 * L69-1 (H1) · ¿Llegó al embudo el registro de prueba? Recibe lo ya contado (sin personas) y dice qué pasó. `null` es «no se pudo
 * leer», que no es lo mismo que «no llegó».
 */
export interface RegistrosDelDia {
  campana: string | null
  /** AAAA-MM-DD, hora de Argentina. */
  dia: string
  cuantos: number
}

export interface InformeDelRegistro {
  /** Con qué sale el script: 0 llegó, 1 no llegó, 2 no se sabe. */
  codigo: 0 | 1 | 2
  lineas: string[]
}

/** La forma de un `utm_content` de anuncio; no puede empezar como una bandera. */
export function marcaValida(marca: string | null): marca is string {
  return marca !== null && /^[A-Za-z0-9._][A-Za-z0-9._-]{0,99}$/.test(marca)
}

/** La campaña la escribe cualquiera en una URL: sin controles (no mueven la terminal) y corta. */
const paraLaTerminal = (texto: string) => texto.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').slice(0, 80)

export function informeDelRegistro(marca: string, filas: readonly RegistrosDelDia[] | null): InformeDelRegistro {
  if (filas === null) return { codigo: 2, lineas: ['No se sabe: no se pudo leer el embudo (¿la base responde?, ¿están las migraciones 064 y 067?).'] }
  const total = filas.reduce((n, f) => n + f.cuantos, 0)
  if (total === 0) return { codigo: 1, lineas: [`No llegó ningún registro con utm_content=${marca}.`] }
  return {
    codigo: 0,
    lineas: [
      `Llegó: ${total} ${total === 1 ? 'registro' : 'registros'} con utm_content=${marca}.`,
      ...filas.map((f) => `  ${f.dia} · ${f.campana ? `campaña ${paraLaTerminal(f.campana)}` : 'sin campaña'} · ${f.cuantos}`),
    ],
  }
}
