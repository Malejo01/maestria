/**
 * P2 · El modelo común de los avisos de la campanita, para el docente y para
 * el alumno (P3). Docente y alumno cambian sólo las fuentes de datos: el aviso
 * que llega a la pantalla tiene siempre esta forma, y un solo componente lo
 * dibuja (components/sistema/aviso-item.tsx).
 *
 * Es una unión discriminada por `tipo`: cada tipo fija su rol semántico (el
 * tinte del círculo) y su ícono en ESTILO_DEL_AVISO, así que no hay forma de
 * armar un "reporte" verde o una "tarea terminada" con bandera.
 */

/** El rol semántico del aviso: decide el tinte del círculo del ícono (tokens de app/tokens.css). */
export type RolDeAviso = 'exito' | 'informacion' | 'atencion'

/** Íconos de lucide, por nombre del sistema (el componente los resuelve). */
export type IconoDeAviso = 'checkLista' | 'personaMas' | 'bandera' | 'tareaNueva' | 'reloj' | 'diagnostico' | 'resuelto' | 'trofeo' | 'llama' | 'repaso' | 'novedad' | 'sugerencia'

/** DC3.2 · Un tono propio para el círculo del ícono de un tipo, distinto del de su rol (ver aviso-item.tsx). */
export type TonoDeAviso = 'sugerencia'

export type TipoDeAviso =
  // Docente (O10)
  | 'tareaTerminada'
  | 'alumnosNuevos'
  | 'reporte'
  // Docente (ronda T · C2): el pago desde la app se acreditó
  | 'pagoAcreditado'
  // Docente (ronda V · V3): un docente que recomendó pagó, +30 días
  | 'referidoPremio'
  // Admin (ronda Y · Y1): fallan muchas generaciones o hay un pago para revisar
  | 'alertaSistema'
  // Docente y alumno (ronda Y · Y3): una novedad de MaestrIA
  | 'novedad'
  // Docente (tanda AC · AC1): un alumno nuevo no entró por el cupo del plan gratis
  | 'muroDelPlan'
  // Docente (tanda AC · AC5): el resumen de «Esta semana» de los lunes
  | 'resumenSemanal'
  // Docente (tanda AY · AY2): una invitación lleva 48 h sin usarse
  | 'invitadoSinEntrar'
  // Docente (tanda AY · AY3): un alumno rinde en 7 o en 2 días
  | 'examenCerca'
  // Alumno (P3)
  | 'tareaNueva'
  | 'vencePronto'
  // Alumno (EQE6.2): cambió la fecha de una tarea o se volvió a abrir; o su docente le dio otro intento (EQE6.1)
  | 'tareaCambio'
  | 'otroIntento'
  | 'diagnosticoNuevo'
  // Alumno (EQD2.1): su docente le corrigió algo de un intento
  | 'tareaCorregida'
  | 'reporteResuelto'
  | 'temaSuperado'
  // Alumno (ronda X · X2): hay preguntas para repasar hoy
  | 'repasoDelDia'
  // Alumna con cuenta (tanda DB · DB2): la docente de su curso le sugirió temas (vigente 7 días)
  | 'sugerenciaDelCurso'

export const ESTILO_DEL_AVISO: Record<TipoDeAviso, { rol: RolDeAviso; icono: IconoDeAviso }> = {
  tareaTerminada: { rol: 'exito', icono: 'checkLista' },
  alumnosNuevos: { rol: 'informacion', icono: 'personaMas' },
  reporte: { rol: 'atencion', icono: 'bandera' },
  pagoAcreditado: { rol: 'exito', icono: 'resuelto' },
  referidoPremio: { rol: 'exito', icono: 'trofeo' },
  alertaSistema: { rol: 'atencion', icono: 'bandera' },
  novedad: { rol: 'informacion', icono: 'novedad' },
  muroDelPlan: { rol: 'atencion', icono: 'personaMas' },
  resumenSemanal: { rol: 'informacion', icono: 'checkLista' },
  invitadoSinEntrar: { rol: 'informacion', icono: 'personaMas' },
  examenCerca: { rol: 'atencion', icono: 'reloj' },
  tareaNueva: { rol: 'informacion', icono: 'tareaNueva' },
  vencePronto: { rol: 'atencion', icono: 'reloj' },
  tareaCambio: { rol: 'atencion', icono: 'reloj' },
  otroIntento: { rol: 'informacion', icono: 'tareaNueva' },
  diagnosticoNuevo: { rol: 'informacion', icono: 'diagnostico' },
  tareaCorregida: { rol: 'exito', icono: 'checkLista' },
  reporteResuelto: { rol: 'exito', icono: 'resuelto' },
  temaSuperado: { rol: 'exito', icono: 'trofeo' },
  repasoDelDia: { rol: 'informacion', icono: 'repaso' },
  sugerenciaDelCurso: { rol: 'informacion', icono: 'sugerencia' },
}

/**
 * DC3.2 · Estilo extra por tipo, sin tocar el rol: `detalleDestacado` sube el peso del detalle (la materia)
 * y `tono` le da al ícono un tinte propio. Los tipos que no figuran se dibujan como siempre.
 */
export const ESTILO_EXTRA_DEL_AVISO: Partial<Record<TipoDeAviso, { detalleDestacado?: boolean; tono?: TonoDeAviso }>> = {
  sugerenciaDelCurso: { detalleDestacado: true, tono: 'sugerencia' },
}

interface AvisoBase<T extends TipoDeAviso> {
  tipo: T
  /** Estable entre pedidos: la clave de React y de la animación. */
  clave: string
  rol: (typeof ESTILO_DEL_AVISO)[T]['rol']
  icono: (typeof ESTILO_DEL_AVISO)[T]['icono']
  /** Corto, en negrita: "8 terminaron la tarea". */
  titulo: string
  /** Una línea: "Matemática 1 Virtual · Práctica de funciones". */
  detalle: string
  /** A dónde lleva tocar la fila. */
  href: string
  /** El evento más nuevo del aviso (ISO). Decide el orden, el grupo del día y si es no leído. */
  fecha: string
  noLeido: boolean
  /**
   * AY2/AY3 · Una acción aparte de la fila (un botón debajo): «Mandarle el link» por WhatsApp o ir a la
   * ficha. No va dentro del link de la fila (un link no se anida en otro).
   */
  accion?: { etiqueta: string; href: string; /** true = otra pestaña (WhatsApp). */ externa?: boolean }
}

export type Aviso = { [T in TipoDeAviso]: AvisoBase<T> }[TipoDeAviso]

/** Lo que devuelven las dos APIs de la campanita. */
export interface RespuestaDeAvisos {
  avisos: Aviso[]
  vistoEl: string | null
  /**
   * Si se puede guardar "leído". Falso con la válvula (sin la 035/034): la
   * campanita muestra los avisos sin contador ni "Marcar todo como leído".
   */
  puedeMarcar: boolean
}

/**
 * Cuándo se miró la campanita por última vez. `puedeMarcar` falso es la
 * válvula (falta la columna o la tabla): nada cuenta como no leído.
 */
export interface Lectura {
  vistoEl: string | null
  puedeMarcar: boolean
  /** EQB24.2 · Cuándo se creó la cuenta (`users.created_at`), leído junto con lo anterior. */
  cuentaDesde?: string | null
}

export function esNoLeido(fecha: string, lectura: Lectura): boolean {
  return lectura.puedeMarcar && (!lectura.vistoEl || fecha > lectura.vistoEl)
}

/** Arma un aviso con el estilo de su tipo. Todas las fuentes pasan por acá. */
export function crearAviso<T extends TipoDeAviso>(
  tipo: T,
  datos: { clave: string; titulo: string; detalle: string; href: string; fecha: string; accion?: AvisoBase<TipoDeAviso>['accion'] },
  lectura: Lectura,
): AvisoBase<T> {
  const { rol, icono } = ESTILO_DEL_AVISO[tipo]
  return { tipo, ...datos, rol, icono, noLeido: esNoLeido(datos.fecha, lectura) } as AvisoBase<T>
}
