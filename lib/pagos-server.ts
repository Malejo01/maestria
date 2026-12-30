import { sql } from '@/lib/db'
import { idPositivoDeRuta } from '@/lib/id-valido'
import { enviarEventoDeHito } from '@/lib/meta-capi-hitos'
import { marcarHitoDespues } from '@/lib/hitos-server'
import { MOTIVO_DEL_RECHAZO, validarCodigo, type CodigoDeDescuento, type ResultadoDelCodigo } from '@/lib/codigos-descuento'
import { buscarCodigo, liberarUso, registrarUso, reservarUso } from '@/lib/codigos-descuento-server'
import { acreditarPlan, marcarFundadora } from '@/lib/planes-server'
import { acreditarPase, acreditarPaseDelInstituto, acreditarPaseHasta, esDelPilotoGratis, materiaParaElPase, pasesVigentes } from '@/lib/autodidacta-server'
import { materiaDelUsuarioEsDeUnInstitutoActivo } from '@/lib/portal-institucion-server'
import { leerCalendarioDeLaMateria } from '@/lib/instituciones-calendario-server'
import { fechaDeCalendarioValida, turnoVigenteOProximo } from '@/lib/instituciones-calendario'
import { alcanceDelPase, esAlcanceDeTodas, tipoDeTurnoDelAlcance, VARIABLE_DEL_PRECIO } from '@/lib/pases-del-instituto'
import { diaIsoAR } from '@/lib/fecha-ar'
import { linkDePago, type NivelPlan } from '@/lib/planes'
import { linkDeWhatsApp } from '@/lib/precios'
import { armarCobro, descuentoDelInstituto, estadoDelPago, nuevoVencimiento, queSePaga, type Cobro, type PedidoDePago, pagoVencido, linkDeReintento } from '@/lib/pagos'
import { consultarPago, crearPreferencia, esDePrueba, type Pedir } from '@/lib/mercadopago'
import { captureRouteFailure } from '@/lib/observability'
import { premiarReferidos, validarCodigoDeReferido } from '@/lib/referidos-server'
import { PAGAR as T } from '@/lib/textos'
import { faltaLaTabla } from '@/lib/valvula-de-migracion'

/**
 * Ronda T · C2 — Pagar desde la app: el resumen, el checkout y el webhook.
 *
 * LA VÁLVULA: sin `MERCADOPAGO_ACCESS_TOKEN` (o sin la 039), el pago vuelve a
 * lo de antes: el link fijo de Mercado Pago y la acreditación a mano; con un
 * código, "Escribile a Mauro para pagar con tu código" con WhatsApp.
 */

export interface ResumenDelPago {
  cobro: Cobro | null
  /** El código: ok con su porcentaje, o el motivo del rechazo en palabras. */
  codigo: { texto: string; ok: true; porcentaje: number } | { texto: string; ok: false; motivo: string } | null
  /** Hay Checkout Pro (token y tabla). Si no, `manual`. */
  conCheckout: boolean
  /** La válvula: el link fijo y, con código, WhatsApp a Mauro. */
  manual: { link: string | null; whatsapp: string | null } | null
  /** BI4: el código cubre todo el pase: se activa sin Mercado Pago. */
  canje: boolean
  /** COM3 · El porcentaje del beneficio del instituto, si es el descuento que se aplicó (ganó al código o no hay código). */
  descuentoInstituto: number | null
  /** COM4c · El pedido no tiene sentido (un pase del instituto sin instituto, sin la 081 o sin turno): no hay cobro y la ruta da 400. */
  pedidoInvalido?: true
  /** COM4c · Por qué no hay cobro, en palabras (ya es gratis, ya tiene el pase); sin él, `pedidoInvalido` es el texto genérico. */
  error?: string
}

/** El cobro con el nombre de la materia del pase, para que se lea en Mercado Pago. */
function conMateria(cobro: Cobro | null, materia: string | null | undefined): Cobro | null {
  // COM4c: los pases de todas las materias no son de la materia desde la que se compraron.
  if (cobro?.alcance && cobro.alcance !== 'mesa_materia') return cobro
  return cobro && materia ? { ...cobro, descripcion: `${cobro.descripcion} · ${materia.slice(0, 60)}` } : cobro
}

/**
 * BI7b · El cobro del pedido. Si falta el precio del pase del alumno pero el
 * código lo cubre entero, el canje no necesita precio (el monto es 0 igual):
 * se arma el cobro con lista 0. Con menos del 100 %, sin precio no hay cobro.
 */
function cobroDelPedido(pedido: PedidoDePago, resultado: ResultadoDelCodigo | null, descuentoInstituto: number | null, turno: Turno | null = null, fechaExamen: string | null = null): Cobro | null {
  const opciones = { descuentoInstituto, turno, fechaExamen }
  const cobro = armarCobro(pedido, resultado, process.env, opciones)
  if (cobro || pedido.plan !== 'pase_alumno' || !resultado?.ok || resultado.porcentaje < 100) return cobro
  // La variable que falta es la del pase de este pedido (COM4c: la de su alcance; si no, la de siempre).
  const variable = pedido.alcance ? VARIABLE_DEL_PRECIO[pedido.alcance] : 'MAESTRIA_PRECIO_PASE_ALUMNO'
  const conLista = armarCobro(pedido, resultado, { ...process.env, [variable]: '1' }, opciones)
  return conLista ? { ...conLista, montoLista: 0, monto: 0 } : null
}

type Turno = { nombre: string; hasta: string }

async function fechaDelExamen(userId: string, programId: number): Promise<string | null> {
  return (await materiaParaElPase(userId, programId))?.fechaExamen ?? null
}

/**
 * COM4c · El contexto de un pase del instituto, decidido por el servidor (nunca por el cuerpo): la materia tiene que ser de esta
 * persona y de un instituto con el portal activo, y el turno sale del calendario de ESE instituto. `ok: false` es un pedido inválido.
 * - Sin la 081 (calendario sin leer), `mesa_todas` y `cuatrimestral` no existen. `mesa_materia` sigue: sin turno cae a examen + 7.
 * - Con la 081 pero sin un turno vigente o que venga, tampoco los de todas.
 * Sin alcance (el pase de siempre) solo se lee la fecha del examen de la materia, para decir hasta cuándo vale (E13).
 */
async function contextoDelAlcance(userId: string, pedido: PedidoDePago): Promise<{ ok: true; turno: Turno | null; institucionId: number | null; fechaExamen?: string | null } | { ok: false; error: string }> {
  // DEUDA: el pase de siempre (sin alcance) no se rechaza durante el piloto ni con un pase vigente; la pantalla (COM4d) no lo ofrece.
  if (!pedido.alcance) {
    const fechaExamen = pedido.plan === 'pase_alumno' && pedido.materia ? await fechaDelExamen(userId, pedido.materia) : null
    return { ok: true, turno: null, institucionId: null, fechaExamen }
  }
  const invalido = { ok: false as const, error: T.pedidoInvalido }
  if (!pedido.materia || !(await materiaDelUsuarioEsDeUnInstitutoActivo(userId, pedido.materia))) return invalido
  const ahora = new Date()
  // Durante el piloto la materia es gratis: no se cobra nada.
  if (await esDelPilotoGratis(pedido.materia, ahora)) return { ok: false, error: T.yaEsGratis }
  const instituto = await leerCalendarioDeLaMateria(pedido.materia)
  if (!instituto) return invalido
  const delTurno = turnoVigenteOProximo(instituto.calendario, tipoDeTurnoDelAlcance(pedido.alcance), diaIsoAR(ahora))
  const turno = delTurno ? { nombre: delTurno.nombre, hasta: delTurno.hasta } : null
  if (esAlcanceDeTodas(pedido.alcance) && (!instituto.conCalendario || !turno)) return invalido
  // Un pase que ya llega hasta el final de ese turno lo cubre: el de la materia solo cubre «una materia por mesa»; el del instituto, los tres.
  const vigentes = await pasesVigentes(userId, pedido.materia, ahora)
  const cubierto = (hasta: string | null) => hasta !== null && (turno === null || hasta >= turno.hasta)
  if (cubierto(vigentes.delInstituto) || (pedido.alcance === 'mesa_materia' && cubierto(vigentes.deLaMateria))) return { ok: false, error: T.yaTenesElPase }
  // E13: sin turno (solo «una materia por mesa») el pase vale hasta el examen + 7, y lo que se lee antes de pagar es esa fecha.
  const fechaExamen = turno ? null : await fechaDelExamen(userId, pedido.materia)
  return { ok: true, turno, institucionId: instituto.institucionId, fechaExamen }
}

/**
 * COM3 · El porcentaje del beneficio del instituto para ESTE pedido, o null. Lo decide el servidor: la variable de entorno y la
 * materia (que ya validó `pagadorDelPedido` como del usuario); nada del cuerpo del pedido entra. Solo el pase de una materia.
 * Sin la variable no se consulta la base.
 */
async function descuentoDelPedido(userId: string, pedido: PedidoDePago): Promise<number | null> {
  if (pedido.plan !== 'pase_alumno' || !pedido.materia) return null
  const porcentaje = descuentoDelInstituto()
  if (porcentaje === null) return null
  return (await materiaDelUsuarioEsDeUnInstitutoActivo(userId, pedido.materia)) ? porcentaje : null
}

async function validar(userId: string, pedido: PedidoDePago, texto: string): Promise<ResultadoDelCodigo | null> {
  if (!texto.trim()) return null
  // V3: el código de referido de otro docente vale como uno de C1 (10 % en el primer pago).
  const deReferido = await validarCodigoDeReferido(texto, userId, queSePaga(pedido))
  if (deReferido) return deReferido
  const encontrado = await buscarCodigo(texto, userId)
  return validarCodigo({
    codigo: encontrado?.codigo ?? null,
    que: queSePaga(pedido),
    primerUsoDeLaPersona: encontrado?.primerUsoDeLaPersona ?? null,
    ahora: new Date(),
  })
}

async function hayTablaDePagos(): Promise<boolean> {
  try {
    await sql`SELECT 1 FROM pagos LIMIT 0`
    return true
  } catch (error) {
    if (faltaLaTabla(error)) return false
    throw error
  }
}

/** Lo que se muestra antes de pagar: lista, código, total y cómo se paga. */
export async function resumenDelPago(userId: string, pedido: PedidoDePago, textoDelCodigo: string, materia?: string | null): Promise<ResumenDelPago> {
  const contexto = await contextoDelAlcance(userId, pedido)
  if (!contexto.ok) return { cobro: null, codigo: null, conCheckout: false, manual: null, canje: false, descuentoInstituto: null, pedidoInvalido: true, error: contexto.error }
  const resultado = await validar(userId, pedido, textoDelCodigo)
  const descuentoInstituto = await descuentoDelPedido(userId, pedido)
  let cobro = conMateria(cobroDelPedido(pedido, resultado, descuentoInstituto, contexto.turno, contexto.fechaExamen), materia)
  // COM3: si el beneficio del instituto fue el mayor, el código no se aplica (no se suman).
  const codigoAplicado = cobro?.descuentoInstituto ? null : resultado
  const conCheckout = Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN?.trim()) && (await hayTablaDePagos())
  let codigo: ResumenDelPago['codigo'] =
    resultado === null
      ? null
      : resultado.ok && !codigoAplicado
        ? { texto: resultado.codigo.codigo, ok: false as const, motivo: T.codigoNoHaceFalta }
        : resultado.ok
        ? { texto: resultado.codigo.codigo, ok: true as const, porcentaje: resultado.porcentaje }
        : { texto: textoDelCodigo.trim().toUpperCase(), ok: false as const, motivo: MOTIVO_DEL_RECHAZO[resultado.motivo] }
  // COM4c (C282): el canje es solo del pase de una materia; los de todas no se apoyan en una materia.
  const canjeable = !pedido.alcance || !esAlcanceDeTodas(pedido.alcance)
  let canje = Boolean(cobro && cobro.monto <= 0 && codigoAplicado?.ok && pedido.plan === 'pase_alumno' && codigoAplicado.codigo.id > 0 && canjeable) && (await hayTablaDePagos())
  // Un canje por persona y por código: si ya lo usó en OTRA materia, no se ofrece.
  if (canje && resultado?.ok) {
    const anteriores = await canjesAnteriores(userId, resultado.codigo.id)
    if (anteriores.some((c) => c.materia !== pedido.materia)) {
      canje = false
      // L63-5: el precio sin el código, para poder sacar el pase (con el descuento quedaba en $0 y el botón apagado).
      cobro = conMateria(cobroDelPedido(pedido, null, descuentoInstituto, contexto.turno, contexto.fechaExamen), materia)
      codigo = { texto: resultado.codigo.codigo, ok: false, motivo: motivoDeYaCanjeado(anteriores, seCobraElPase(Boolean(cobro && cobro.montoLista > 0), conCheckout)) }
    }
  }
  // BI7b: un código del 100 % para el pase que no se puede canjear no puede decir que «cubre todo».
  if (!canje && pedido.plan === 'pase_alumno' && resultado?.ok && resultado.porcentaje >= 100 && codigo?.ok) {
    codigo = { texto: resultado.codigo.codigo, ok: false, motivo: T.canje.noSePuedeCanjear }
  }
  // BI7b: la lista inventada (sin precio) solo sirve para canjear; si no se canjea, es «precio a confirmar».
  if (!canje && cobro && cobro.montoLista === 0) cobro = null
  // L59 (K16): sin precio también hace falta cómo escribirnos, haya o no checkout.
  const manual = (conCheckout && cobro) || canje
    ? null
    : {
        link: pedido.plan === 'particular' ? linkDePago(pedido.forma, pedido.cantidad as NivelPlan) : null,
        whatsapp:
          // ux77: sin link fijo, el particular también escribe (si no, quedaba sin ningún botón).
          codigo?.ok || pedido.plan !== 'particular' || !cobro || !linkDePago(pedido.forma, pedido.cantidad as NivelPlan)
            ? linkDeWhatsApp(T.mensajeWhatsApp(cobro?.descripcion ?? '', codigo?.ok ? codigo.texto : null))
            : null,
      }
  return { cobro, codigo, conCheckout, manual, canje, descuentoInstituto: cobro?.descuentoInstituto ?? null }
}

/**
 * Crea la fila del pago y la preferencia de Checkout Pro, con el monto que
 * calculó el servidor. Devuelve el link al que se redirige.
 */
export async function iniciarCheckout(params: {
  userId: string
  email: string | null
  pedido: PedidoDePago
  textoDelCodigo: string
  urlBase: string
  pedir?: Pedir
  /** E2: el nombre de la materia del pase. */
  materia?: string | null
  /** BO2: la declaración «soy mayor de 18 o un adulto responsable paga», que el pase pide al pagar. */
  declaroAdulto?: boolean
  /** COM3 · El monto que la persona vio en el resumen. Si el servidor recalcula otro, no se cobra: `monto_cambio`. */
  montoEsperado?: number
}): Promise<{ ok: true; url: string; pagoId: number; canje?: boolean } | { ok: false; error: string; codigo?: 'monto_cambio' }> {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim()
  // BI4: el canje (monto 0) no pasa por Mercado Pago, así que no necesita el token; el resto sí.
  if (!token && !params.textoDelCodigo.trim()) return { ok: false, error: T.sinCheckout }
  // COM4c: un pase del instituto sin instituto, sin la 081, sin turno, en el piloto o ya cubierto no es un pedido (y no cobra nada).
  const contexto = await contextoDelAlcance(params.userId, params.pedido)
  if (!contexto.ok) return { ok: false, error: contexto.error }
  const resultado = await validar(params.userId, params.pedido, params.textoDelCodigo)
  if (resultado && !resultado.ok) return { ok: false, error: MOTIVO_DEL_RECHAZO[resultado.motivo] }
  const cobro = conMateria(cobroDelPedido(params.pedido, resultado, await descuentoDelPedido(params.userId, params.pedido), contexto.turno, contexto.fechaExamen), params.materia)
  if (!cobro) return { ok: false, error: T.sinPrecio }
  // COM3: lo que se vio tiene que ser lo que se cobra; si cambió (el código, el beneficio, el precio), se vuelve a mostrar antes de cobrar.
  if (params.montoEsperado !== undefined && params.montoEsperado !== cobro.monto) return { ok: false, error: T.montoCambio, codigo: 'monto_cambio' }
  // COM3: si ganó el beneficio del instituto, el código ni se registra, ni se reserva ni se gasta.
  const codigoAplicado = cobro.descuentoInstituto ? null : resultado
  if (cobro.monto <= 0) {
    // BI4: un código del 100 % para el pase del alumno se canjea sin Mercado Pago.
    if (codigoAplicado?.ok && cobro.pedido.plan === 'pase_alumno' && codigoAplicado.codigo.id > 0) {
      // COM4c (C282): un código del 100 % no canjea los pases de todas las materias.
      if (cobro.alcance && esAlcanceDeTodas(cobro.alcance)) return { ok: false, error: T.canje.noSePuedeCanjear }
      return canjearPase(params.userId, cobro, codigoAplicado.codigo)
    }
    return { ok: false, error: T.montoCero }
  }
  if (!token) return { ok: false, error: T.sinCheckout }
  // BO2: el pase de alumno se paga con la declaración hecha (el canje al 100 % ya salió arriba: no es un pago).
  if (cobro.pedido.plan === 'pase_alumno' && !params.declaroAdulto) return { ok: false, error: T.declaracionFalta }

  const [fila] = (await sql`
    INSERT INTO pagos (user_id, plan, forma, cantidad, monto_lista, monto, codigo_id, codigo, detalle)
    VALUES (${params.userId}, ${cobro.pedido.plan}, ${cobro.pedido.forma}, ${cobro.pedido.cantidad}, ${cobro.montoLista}, ${cobro.monto},
            ${codigoAplicado?.ok && codigoAplicado.codigo.id > 0 ? codigoAplicado.codigo.id : null}, ${codigoAplicado?.ok ? codigoAplicado.codigo.codigo : null},
            ${JSON.stringify({
              descripcion: cobro.descripcion,
              dias: cobro.dias,
              fundadora: codigoAplicado?.ok ? codigoAplicado.codigo.fundadora : false,
              ...(codigoAplicado?.ok && codigoAplicado.codigo.id === 0 ? { referido: true } : {}),
              ...(cobro.descuentoInstituto ? { descuentoInstituto: cobro.descuentoInstituto } : {}),
              ...(cobro.pedido.materia ? { materia: cobro.pedido.materia } : {}),
              ...detalleDelAlcance(cobro, contexto.institucionId),
              ...(cobro.pedido.plan === 'pase_alumno' ? { declaracionAdulto: true } : {}),
            })})
    RETURNING id
  `) as { id: number }[]
  const pagoId = Number(fila.id)
  let preferencia: Awaited<ReturnType<typeof crearPreferencia>>
  try {
    preferencia = await crearPreferencia(
      { titulo: `MaestrIA · ${cobro.descripcion}`, monto: cobro.monto, externalReference: String(pagoId), urlBase: params.urlBase, emailDelPagador: params.email },
      token,
      params.pedir,
    )
  } catch (error) {
    // BQ2b: sin preferencia no hay link ni webhook que esperar: la fila no queda huérfana en «pendiente» (igual que el canje).
    try {
      await sql`UPDATE pagos SET estado = 'cancelado', actualizado_el = NOW() WHERE id = ${pagoId} AND estado = 'pendiente'`
    } catch (errorAlCancelar) {
      // Lo importante es el error original (se relanza abajo); LS318: la fila huérfana en «pendiente» se avisa aparte.
      captureRouteFailure(errorAlCancelar, { endpoint: 'lib/pagos-server', operation: 'cancelar_pendiente' })
    }
    throw error
  }
  await sql`UPDATE pagos SET mp_preference_id = ${preferencia.id}, actualizado_el = NOW() WHERE id = ${pagoId}`
  const url = esDePrueba(token) && preferencia.sandboxInitPoint ? preferencia.sandboxInitPoint : preferencia.initPoint
  return { ok: true, url, pagoId }
}

/**
 * COM4c (C280) · Lo que se fija AL COBRAR: el alcance, el turno y el día límite (y el instituto, para los de todas las materias). El
 * webhook acredita con esto, no con el calendario de después: si Mauro lo cambia, el pase pagado no se acorta. E13: el día límite
 * (`hasta`) se guarda en todo pase del alumno, también sin turno y en el de siempre: es el que se le prometió, aunque después cambie
 * o pase la fecha del examen.
 */
function detalleDelAlcance(cobro: Cobro, institucionId: number | null): Record<string, unknown> {
  return {
    ...(cobro.alcance ? { alcance: cobro.alcance } : {}),
    ...(cobro.turno ? { turno: cobro.turno } : {}),
    ...(cobro.paseHasta ? { hasta: cobro.paseHasta } : {}),
    ...(institucionId !== null && cobro.alcance && esAlcanceDeTodas(cobro.alcance) ? { institucionId } : {}),
  }
}

/**
 * BI4 · El canje: el cobro dio $0 con un código válido para el pase del
 * alumno. No hay Mercado Pago: se reserva el uso del código (atómico con el
 * tope, `reservarUso`), se deja la fila en `pagos` pendiente y recién aprobada tras acreditar, con
 * `detalle.canje` y se acredita con la MISMA función que usa el webhook al
 * aprobar un pago (`acreditarDesdePago`: pase hasta el examen + 7 y uso del
 * código). Si algo falla después de reservar, el uso se devuelve.
 */
/**
 * BI4: los canjes ya aprobados de esta persona con este código (una por materia). L63-5: y el de una cuenta que borró (`canjeado_antes`,
 * de la 088), sin pago ni materia: no coincide con ninguna, así que no se canjea otra vez. `to_jsonb`: sin la columna no sale nada.
 */
async function canjesAnteriores(userId: string, codigoId: number): Promise<{ pagoId: number; materia: number | null }[]> {
  const filas = (await sql`
    SELECT id, detalle ->> 'materia' AS materia FROM pagos
    WHERE user_id = ${userId} AND codigo_id = ${codigoId} AND plan = 'pase_alumno' AND estado = 'aprobado' AND detalle ->> 'canje' = 'true'
    UNION ALL
    SELECT 0, NULL FROM codigos_descuento_usos u
    WHERE u.user_id = ${userId} AND u.codigo_id = ${codigoId} AND (to_jsonb(u) ->> 'canjeado_antes')::boolean
    ORDER BY id
  `) as { id: number; materia: string | null }[]
  return filas.map((f) => ({ pagoId: Number(f.id), materia: f.materia ? Number(f.materia) : null }))
}

/** L63-5 · «Con el pase seguís en esta» solo si hay un canje con su pago; el de una cuenta borrada no dejó ninguno. */
const motivoDeYaCanjeado = (anteriores: { pagoId: number }[], seCobra: boolean) =>
  anteriores.some((c) => c.pagoId > 0) ? T.canje.otraMateria : seCobra ? T.canje.yaUsadoAntes : T.canje.yaUsadoAntesSinCobro

/** L66 · Si el pase se puede sacar de alguna forma: con precio, y por Mercado Pago o escribiendo. */
const seCobraElPase = (conPrecio: boolean, conCheckout: boolean) => conPrecio && (conCheckout || linkDeWhatsApp('') !== null)

async function canjearPase(userId: string, cobro: Cobro, codigo: CodigoDeDescuento): Promise<{ ok: true; url: string; pagoId: number; canje: true } | { ok: false; error: string }> {
  // Sin la tabla de pagos no hay dónde dejar el rastro: queda como antes (escribirle a Mauro).
  if (!(await hayTablaDePagos())) return { ok: false, error: T.montoCero }
  const reserva = await reservarUso(codigo.id, userId)
  if (reserva === 'agotado') return { ok: false, error: MOTIVO_DEL_RECHAZO.agotado }
  const url = `/autodidacta/${cobro.pedido.materia}`
  if (reserva === 'ya_estaba') {
    // Un canje por persona y por código: el mismo pedido es idempotente (no vuelve a acreditar); otra materia, no.
    const anteriores = await canjesAnteriores(userId, codigo.id)
    const mismo = anteriores.find((c) => c.materia === cobro.pedido.materia)
    if (mismo) return { ok: true, url, pagoId: mismo.pagoId, canje: true }
    if (anteriores.length > 0) return { ok: false, error: motivoDeYaCanjeado(anteriores, seCobraElPase(cobro.montoLista > 0, Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN?.trim()))) }
  }
  let pagoId: number | null = null
  try {
    const [fila] = (await sql`
      INSERT INTO pagos (user_id, plan, forma, cantidad, monto_lista, monto, codigo_id, codigo, estado, detalle)
      VALUES (${userId}, ${cobro.pedido.plan}, ${cobro.pedido.forma}, ${cobro.pedido.cantidad}, ${cobro.montoLista}, 0,
              ${codigo.id}, ${codigo.codigo}, 'pendiente',
              ${JSON.stringify({ descripcion: cobro.descripcion, dias: cobro.dias, fundadora: false, canje: true, ...(cobro.pedido.materia ? { materia: cobro.pedido.materia } : {}), ...detalleDelAlcance(cobro, null) })})
      RETURNING id, user_id, plan, forma, cantidad, monto, codigo_id, detalle
    `) as Record<string, unknown>[]
    pagoId = Number(fila.id)
    await acreditarDesdePago(fila)
    await sql`UPDATE pagos SET estado = 'aprobado', acreditado_el = NOW(), actualizado_el = NOW() WHERE id = ${pagoId}`
    return { ok: true, url, pagoId, canje: true }
  } catch (error) {
    // Nada de pagos huérfanos: la fila queda cancelada y el uso nuevo se devuelve.
    if (pagoId !== null) {
      try {
        await sql`UPDATE pagos SET estado = 'cancelado', actualizado_el = NOW() WHERE id = ${pagoId}`
      } catch (errorAlCancelar) {
        // Lo importante es el error original; LS318: la fila que no se pudo cancelar se avisa aparte.
        captureRouteFailure(errorAlCancelar, { endpoint: 'lib/pagos-server', operation: 'cancelar_canje' })
      }
    }
    if (reserva === 'nuevo') {
      try {
        await liberarUso(codigo.id, userId)
      } catch (errorAlLiberar) {
        // LS318: el uso del código que no se devolvió se avisa aparte (el error original se relanza igual).
        captureRouteFailure(errorAlLiberar, { endpoint: 'lib/pagos-server', operation: 'liberar_uso_del_codigo' })
      }
    }
    throw error
  }
}

export type ResultadoDeLaNotificacion = 'acreditado' | 'ya_estaba' | 'rechazado' | 'pendiente' | 'desconocido' | 'sin_persona'

/**
 * El webhook: consulta el pago a la API (nunca confía en el cuerpo), busca la
 * fila por `external_reference` y, si está aprobado, acredita UNA sola vez: el
 * paso a 'aprobado' es un UPDATE condicionado, así que dos notificaciones del
 * mismo pago no acreditan dos veces.
 */
export async function procesarNotificacion(paymentId: string, pedir?: Pedir): Promise<ResultadoDeLaNotificacion> {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim()
  if (!token) return 'desconocido'
  const pago = await consultarPago(paymentId, token, pedir)
  // LS369: solo dígitos y dentro de int4 (`Number('4.1e1')` daba 41 y un número enorme hacía fallar el UPDATE con «out of range»).
  const pagoId = idPositivoDeRuta(pago.externalReference ?? '')
  if (pagoId === null) return 'desconocido'
  const estado = estadoDelPago(pago.status)

  if (estado !== 'aprobado') {
    // L62-2: el porqué del estado, para no decir «en revisión» de un cupón en efectivo que falta pagar.
    const porque = JSON.stringify(pago.detalleDelEstado ? { statusDetail: pago.detalleDelEstado } : {})
    await sql`
      UPDATE pagos SET estado = ${estado}, mp_payment_id = COALESCE(mp_payment_id, ${pago.id}), actualizado_el = NOW()
      WHERE id = ${pagoId} AND estado <> 'aprobado'
    `
    await sql`
      UPDATE pagos SET detalle = (COALESCE(detalle, '{}'::jsonb) - 'statusDetail') || ${porque}::jsonb
      WHERE id = ${pagoId} AND estado <> 'aprobado'
    `
    if (estado === 'cancelado') {
      // L32-c (C479): la devolución de un pago sin persona es lo que se esperaba; lo saca de «Para devolver». Solo la del mismo pago de
      // Mercado Pago: devolver un segundo cobro de la misma fila no devuelve el primero.
      await sql`
        UPDATE pagos SET detalle = COALESCE(detalle, '{}'::jsonb) || '{"devuelto": true}'::jsonb, actualizado_el = NOW()
        WHERE id = ${pagoId} AND detalle ->> 'sin_persona' = 'true' AND mp_payment_id = ${pago.id}
      `
      // LS369: un reembolso o contracargo de un pago que YA se acreditó no desacredita (decisión pendiente): al menos se avisa.
      await avisarSiYaEstabaAcreditado(pagoId, pago.id, 'reembolsoDeUnPagoAcreditado', `el pago ${pago.id} figura «${pago.status}»`)
    }
    return estado === 'pendiente' ? 'pendiente' : 'rechazado'
  }

  const filas = (await sql`
    UPDATE pagos SET estado = 'aprobado', mp_payment_id = ${pago.id}, acreditado_el = NOW(), actualizado_el = NOW(),
      detalle = CASE WHEN user_id IS NULL
        THEN (COALESCE(detalle, '{}'::jsonb) - 'revisar') || '{"sin_persona": true}'::jsonb
        ELSE COALESCE(detalle, '{}'::jsonb) - 'revisar' END
    WHERE id = ${pagoId} AND estado <> 'aprobado'
    RETURNING id, user_id, plan, forma, cantidad, monto, codigo_id, detalle
  `) as Record<string, unknown>[]
  const fila = filas[0]
  if (!fila) {
    // LS369: otro pago aprobado de Mercado Pago contra una fila que ya acreditó con otro pago: la persona pagó dos veces.
    await avisarSiYaEstabaAcreditado(pagoId, pago.id, 'pagoDuplicado')
    return 'ya_estaba'
  }

  // BQ2b · Lo que no se puede comprobar no se acredita: la moneda tiene que ser pesos argentinos y el monto, el que pedimos.
  // Si Mercado Pago no informa uno de los dos, tampoco: queda para revisar con su motivo.
  const motivo = motivoParaRevisar(pago, Number(fila.monto))
  if (motivo) {
    captureRouteFailure(new Error(`Pago ${pagoId}: ${motivo.descripcion} (se pidió ${fila.monto} ARS)`), {
      endpoint: '/api/pagos/mercadopago',
      operation: motivo.revisar,
    })
    // Y1: queda marcado para revisar (la salud del sistema lo muestra y avisa al admin).
    await sql`
      UPDATE pagos SET estado = 'pendiente', acreditado_el = NULL,
        detalle = COALESCE(detalle, '{}'::jsonb) || ${JSON.stringify({ revisar: motivo.revisar, montoCobrado: pago.monto, monedaCobrada: pago.moneda })}::jsonb
      WHERE id = ${pagoId} AND estado = 'aprobado'
    `
    return 'pendiente'
  }

  // L32-b (C471): la cuenta se borró (con la 086, `user_id` queda NULL). No hay a quién acreditarle, ni hito ni Meta. La fila queda
  // «aprobada», que es lo que corta el reintento; la devolución la hace una persona. A Sentry va solo el id del pago.
  if (fila.user_id === null) {
    captureRouteFailure(new Error(`Pago ${pagoId}: aprobado sin persona, hay que devolverlo a mano`), { endpoint: '/api/pagos/mercadopago', operation: 'pagoSinPersona' })
    return 'sin_persona'
  }

  try {
    await acreditarDesdePago(fila)
  } catch (error) {
    await dejarParaReintentar(pagoId)
    throw error
  }
  // AW1: el primer pago aprobado del docente (idempotente; nunca lanza).
  // AW3b: y a Meta, una vez, con el monto del pago.
  const pagador = String(fila.user_id)
  const monto = Number(fila.monto)
  if (!Number.isFinite(monto)) console.warn('[meta-capi] Purchase sin monto numérico: no se manda')
  marcarHitoDespues(
    pagador,
    'primer_pago',
    undefined,
    Number.isFinite(monto) ? () => enviarEventoDeHito({ userId: pagador, evento: 'Purchase', hito: 'primer_pago', valor: monto, moneda: 'ARS' }) : undefined,
  )
  return 'acreditado'
}

/**
 * LS369 · Avisa (Sentry, nunca lanza) cuando la fila ya estaba acreditada y lo que llega es otra cosa: un reembolso, o un segundo pago
 * (otro `mp_payment_id`) aprobado para la misma fila. No cambia el estado: devolver la plata o quitar el plan lo decide una persona.
 * Una notificación repetida del MISMO pago (mismo id) no avisa.
 * L32-c: una fila sin persona nunca se acreditó, así que su devolución no se avisa; un segundo cobro sí, sin decir «acreditado».
 */
async function avisarSiYaEstabaAcreditado(pagoId: number, mpPaymentId: string, operation: string, detalle?: string): Promise<void> {
  try {
    const filas = (await sql`
      SELECT mp_payment_id, detalle ->> 'sin_persona' = 'true' AS sin_persona FROM pagos WHERE id = ${pagoId} AND estado = 'aprobado'
    `) as { mp_payment_id: string | null; sin_persona?: boolean | null }[]
    const acreditado = filas[0]
    if (!acreditado) return
    if (operation === 'pagoDuplicado' && String(acreditado.mp_payment_id ?? '') === mpPaymentId) return
    if (operation === 'reembolsoDeUnPagoAcreditado' && acreditado.sin_persona) return
    const como = acreditado.sin_persona ? 'sin persona, cobrado' : 'acreditado'
    captureRouteFailure(new Error(`Pago ${pagoId} (${como} con el pago de Mercado Pago ${acreditado.mp_payment_id}): ${detalle ?? `llegó otro pago aprobado, ${mpPaymentId}`}`), {
      endpoint: '/api/pagos/mercadopago',
      operation,
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/pagos/mercadopago', operation: 'avisar_si_ya_estaba_acreditado' })
  }
}

/** BQ2b · Por qué un pago aprobado no se acredita solo, o null si moneda y monto coinciden con lo pedido. */
export function motivoParaRevisar(pago: { monto: number | null; moneda: string | null }, montoPedido: number): { revisar: 'monedaDistinta' | 'montoDesconocido' | 'montoDistinto'; descripcion: string } | null {
  if (pago.moneda !== null && pago.moneda !== 'ARS') return { revisar: 'monedaDistinta', descripcion: `Mercado Pago cobró en ${pago.moneda}` }
  if (pago.moneda === null || pago.monto === null) return { revisar: 'montoDesconocido', descripcion: 'Mercado Pago no informó el monto o la moneda' }
  if (Math.abs(pago.monto - montoPedido) > 1) return { revisar: 'montoDistinto', descripcion: `Mercado Pago cobró ${pago.monto}` }
  return null
}

/**
 * LS274 · Si acreditar lo que se pagó falla, la fila NO puede quedar «aprobada»: el paso a «aprobado» es lo que hace
 * idempotente al webhook, así que con la fila aprobada el reintento de Mercado Pago daba `ya_estaba` y la persona
 * pagaba sin que se le acreditara nada. Vuelve a «pendiente» marcada para revisar (la salud del sistema la muestra) y
 * el próximo aviso del mismo pago la procesa de nuevo (al aprobarse otra vez se le saca `revisar`). Un canje (fila `pendiente`) no se toca: no cambia nada.
 * Si este UPDATE de reversión también falla, la fila queda «aprobada» sin acreditar: es inevitable (la base no responde) y se ve en Sentry por el error original.
 */
async function dejarParaReintentar(pagoId: number): Promise<void> {
  try {
    await sql`
      UPDATE pagos SET estado = 'pendiente', acreditado_el = NULL,
        detalle = COALESCE(detalle, '{}'::jsonb) || ${JSON.stringify({ revisar: 'falloAlAcreditar' })}::jsonb
      WHERE id = ${pagoId} AND estado = 'aprobado'
    `
  } catch (error) {
    // Lo importante es el error original; LS318: un pago aprobado que no vuelve a «pendiente» no se reintenta solo: hay que revisarlo a mano.
    captureRouteFailure(error, { endpoint: 'lib/pagos-server', operation: 'dejar_para_reintentar' })
  }
}

/**
 * LS274 · Lo que va DESPUÉS de acreditar el plan o el pase: si falla, queda en Sentry y no se revierte (reintentar sumaría el plan dos veces).
 * Cambio a propósito en el canje al 100 %: antes, un fallo de `registrarUso` cancelaba la fila y devolvía el uso; ahora va a Sentry y el pase
 * ya acreditado se queda (el uso ya estaba reservado por `reservarUso`, así que `registrarUso` solo repetía ese registro).
 */
async function sinTumbarElPago(paso: () => Promise<unknown>, operation: string): Promise<void> {
  try {
    await paso()
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/pagos/mercadopago', operation })
  }
}

async function acreditarDesdePago(fila: Record<string, unknown>): Promise<void> {
  const userId = String(fila.user_id)
  const detalle = (fila.detalle ?? {}) as { dias?: number; fundadora?: boolean; descripcion?: string; materia?: number; alcance?: string; turno?: string; hasta?: string; institucionId?: number }
  const plan = String(fila.plan)
  // Primera etapa: lo que la persona pagó (el plan o el pase). Si falla, lanza (el webhook deja el pago para reintentar; el canje cancela su fila).
  {
    if (plan === 'particular' || plan === 'aula') {
      const [usuario] = (await sql`SELECT plan_vence_el, plan_notas FROM users WHERE id = ${userId}`) as { plan_vence_el: string | null; plan_notas?: string | null }[]
      // Idempotente: si la respuesta del UPDATE de acreditarPlan se perdió pero la base lo confirmó, la línea de este pago ya está en
      // `plan_notas`; reintentar sumaría los días dos veces y duplicaría la línea. Solo se aprueba. (acreditarPase ya es idempotente: GREATEST de fechas.)
      const yaAcreditado = new RegExp(`Mercado Pago, pago ${Number(fila.id)}(?!\\d)`).test(String(usuario?.plan_notas ?? ''))
      const venceEl = nuevoVencimiento(usuario?.plan_vence_el, Number(detalle.dias ?? 30), new Date())
      if (!yaAcreditado) {
        await acreditarPlan({
          docenteId: userId,
          nivel: (plan === 'aula' ? 1 : Number(fila.cantidad)) as NivelPlan,
          venceEl,
          nota: `Mercado Pago, pago ${fila.id}${fila.codigo_id ? ` con código` : ''}`,
          acreditadoPor: 'Mercado Pago',
          tipo: plan === 'aula' ? 'aula' : 'particular',
          cursos: plan === 'aula' ? Number(fila.cantidad) : undefined,
        })
      }
    }
    // E2: el pase de alumno, a su materia personal (examen + 7).
    if (plan === 'pase_alumno') {
      const alcance = alcanceDelPase(detalle.alcance)
      // Si el aviso llega después del día límite se acredita igual (la persona pagó), pero queda a la vista. Sin datos de la persona.
      if (detalle.hasta && detalle.hasta < diaIsoAR(new Date())) {
        captureRouteFailure(new Error(`Pago ${fila.id}: el pago se acreditó después del día límite del pase (${detalle.hasta})`), { endpoint: '/api/pagos/mercadopago', operation: 'paseVencidoAlAcreditar' })
      }
      if (alcance && esAlcanceDeTodas(alcance)) {
        // COM4c: todas las materias de esa persona en el instituto, hasta el día que se fijó al cobrar. Si no se puede escribir (la 081
        // se fue, el detalle no sirve), lanza: el pago queda para reintentar y a la vista, no «aprobado» sin pase.
        const escrito = await acreditarPaseDelInstituto({ userId, institucionId: Number(detalle.institucionId), alcance, turno: String(detalle.turno ?? ''), hasta: String(detalle.hasta ?? ''), pagoId: Number(fila.id) })
        if (!escrito) throw new Error(`Pago ${fila.id}: no se pudo acreditar el pase del instituto (${alcance})`)
      } else {
        // Una materia. Con turno: el día del turno que se pagó. Sin turno: la mayor entre la fecha prometida al cobrar (`hasta`, si es un
        // día real) y la de acreditarPase al llegar el aviso (examen + 7 u hoy + 7). Las dos se escriben y queda la mayor (`GREATEST`):
        // nunca menos de lo prometido ni menos que antes, aunque el aviso se demore o el examen se mueva.
        const materia = detalle.materia ? Number(detalle.materia) : null
        const conFecha = detalle.turno ? Boolean(detalle.hasta) : fechaDeCalendarioValida(detalle.hasta)
        let ok = false
        if (materia !== null) {
          ok = conFecha ? await acreditarPaseHasta(userId, materia, String(detalle.hasta)) : await acreditarPase(userId, materia)
          if (conFecha && !detalle.turno) ok = (await acreditarPase(userId, materia)) || ok
        }
        // Como los de todas: un pase con fecha que no se pudo escribir deja el pago para reintentar y a la vista.
        if (!ok && conFecha && alcance === 'mesa_materia') throw new Error(`Pago ${fila.id}: no se pudo acreditar el pase de una materia por mesa`)
        if (!ok) {
          captureRouteFailure(new Error(`Pago ${fila.id}: pase sin materia personal de esa persona`), { endpoint: '/api/pagos/mercadopago', operation: 'paseSinMateria' })
        }
      }
    }
  }
  // Segunda etapa: lo que sigue ya no se revierte (el plan está acreditado); si falla, queda en Sentry.
  // V3: el premio del que lo trajo (y los que tenía pendientes quien pagó).
  if (plan === 'particular' || plan === 'aula') await sinTumbarElPago(() => premiarReferidos(userId, Number(fila.id)), 'premiarReferidos')
  if (fila.codigo_id) await sinTumbarElPago(() => registrarUso(Number(fila.codigo_id), userId), 'registrarUsoDelCodigo')
  if (detalle.fundadora) await sinTumbarElPago(() => marcarFundadora({ docenteId: userId, fundadora: true, marcadoPor: 'Mercado Pago (código fundadora)' }), 'marcarFundadora')
}

export interface PagoLeido {
  id: number
  estado: 'pendiente' | 'aprobado' | 'rechazado' | 'cancelado'
  descripcion: string
  monto: number
  acreditadoEl: string | null
  /** E2: el pase de alumno vuelve a su materia. */
  plan?: string
  materia?: number | null
  /** L40-b: pendiente hace más de 7 días. Solo presentación. */
  vencido?: boolean
  /** L62-2: hay un cupón en efectivo generado y sin pagar. */
  faltaPagarElCupon?: boolean
  /** L52 (C628b): adónde volver a armar el mismo pedido (no viene si está aprobado o ya no se puede). */
  reintento?: string
}

/** Para /precios/gracias: el pago, sólo si es de esta persona. */
export async function leerPago(userId: string, pagoId: number, ahora: Date = new Date()): Promise<PagoLeido | null> {
  try {
    const filas = (await sql`
      SELECT id, estado, monto, detalle, acreditado_el, plan, forma, cantidad, creado_el FROM pagos WHERE id = ${pagoId} AND user_id = ${userId}
    `) as Record<string, unknown>[]
    const f = filas[0]
    if (!f) return null
    const detalle = (f.detalle ?? {}) as { descripcion?: string; materia?: number; alcance?: string; revisar?: string; statusDetail?: string }
    const faltaPagarElCupon = f.estado === 'pendiente' && !detalle.revisar && detalle.statusDetail === 'pending_waiting_payment'
    const reintento = f.estado === 'aprobado' ? null : linkDeReintento({ plan: f.plan, forma: f.forma, cantidad: f.cantidad, materia: detalle.materia, alcance: detalle.alcance })
    return {
      ...(reintento ? { reintento } : {}),
      ...(faltaPagarElCupon ? { faltaPagarElCupon } : {}),
      id: Number(f.id),
      estado: f.estado as PagoLeido['estado'],
      descripcion: String(detalle.descripcion ?? ''),
      monto: Number(f.monto),
      acreditadoEl: f.acreditado_el ? new Date(String(f.acreditado_el)).toISOString() : null,
      plan: String(f.plan ?? ''),
      materia: detalle.materia ? Number(detalle.materia) : null,
      vencido: pagoVencido({ estado: String(f.estado), creadoEl: f.creado_el as string | undefined, revisar: detalle.revisar }, ahora),
    }
  } catch (error) {
    if (faltaLaTabla(error)) return null
    throw error
  }
}

/** Para /admin/planes: los últimos pagos. [] sin la 039. */
export async function pagosRecientes(limite = 10, ahora: Date = new Date()): Promise<(PagoLeido & { docente: string; codigo: string | null; creadoEl: string; sinPersona: boolean; devuelto: boolean })[]> {
  try {
    const filas = (await sql`
      SELECT p.id, p.estado, p.monto, p.detalle, p.acreditado_el, p.codigo, p.creado_el, COALESCE(u.name, u.email, p.user_id) AS docente
      FROM pagos p LEFT JOIN users u ON u.id = p.user_id
      ORDER BY p.creado_el DESC LIMIT ${limite}
    `) as Record<string, unknown>[]
    return filas.map((f) => ({
      id: Number(f.id),
      estado: f.estado as PagoLeido['estado'],
      descripcion: String((f.detalle as { descripcion?: string } | null)?.descripcion ?? ''),
      monto: Number(f.monto),
      acreditadoEl: f.acreditado_el ? new Date(String(f.acreditado_el)).toISOString() : null,
      docente: String(f.docente ?? T.admin.cuentaBorrada),
      codigo: typeof f.codigo === 'string' ? f.codigo : null,
      creadoEl: new Date(String(f.creado_el)).toISOString(),
      vencido: pagoVencido({ estado: String(f.estado), creadoEl: f.creado_el as string, revisar: (f.detalle as { revisar?: string } | null)?.revisar }, ahora),
      // L32-b: aprobado por Mercado Pago pero sin cuenta a la que acreditar.
      sinPersona: (f.detalle as { sin_persona?: boolean } | null)?.sin_persona === true,
      // L32-c: llegó la devolución de ese pago.
      devuelto: (f.detalle as { devuelto?: boolean } | null)?.devuelto === true,
    }))
  } catch (error) {
    if (faltaLaTabla(error)) return []
    throw error
  }
}

/** Para la campanita del docente: sus pagos acreditados de las últimas dos semanas. [] sin la 039. */
export async function pagosAcreditadosDe(userId: string): Promise<{ id: number; descripcion: string; acreditadoEl: string }[]> {
  try {
    const filas = (await sql`
      SELECT id, detalle, acreditado_el FROM pagos
      WHERE user_id = ${userId} AND estado = 'aprobado' AND acreditado_el > NOW() - INTERVAL '14 days'
    `) as Record<string, unknown>[]
    return filas.map((f) => ({
      id: Number(f.id),
      descripcion: String((f.detalle as { descripcion?: string } | null)?.descripcion ?? ''),
      acreditadoEl: new Date(String(f.acreditado_el)).toISOString(),
    }))
  } catch (error) {
    if (faltaLaTabla(error)) return []
    throw error
  }
}
