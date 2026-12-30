import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { z } from 'zod'
import { getViewer } from '@/lib/auth-session'
import { viewerParaMateriaDe } from '@/lib/portal-materia-server'
import { guardarResultado, leerMateriaPersonal, registrarUso } from '@/lib/autodidacta-server'
import { puedeGenerar } from '@/lib/autodidacta'
import { guardAiCall } from '@/lib/ai-guard'
import { sumUsage, type AiSdkUsage } from '@/lib/ai-usage'
import { captureRouteFailure } from '@/lib/observability'
import { generarConsignas, corregirRespuestas } from '@/lib/trabajo-practico-ia'
import { firmar, verificar } from '@/lib/firma'
import { TIPOS_DE_TRABAJO, consignasDelPedido, contenidoFirmado, limpiarTemas, porTemaDelTP, tipoDeTrabajoDelPedido, revisarRespuestas, vigente, VIGENCIA_SIN_REVOCAR_MS } from '@/lib/trabajo-practico'
import { seVendeElPase } from '@/lib/pagos'
import { AUTODIDACTA, TRABAJO_PRACTICO as T } from '@/lib/textos'
import { liberarEntrega, marcarCorregida, reservarEntrega } from '@/lib/trabajos-entregados-server'
import { sinTildesYEspacios } from '@/lib/texto-comparable'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

/**
 * Tanda BI · BI3 — El trabajo práctico de una materia personal.
 *  POST {accion:'generar', temas}               → las consignas. Cuenta como una práctica del pase.
 *  POST {accion:'corregir', consignas, respuestas} → la devolución por consigna; guarda el resultado
 *       como `practica` con el `por_tema` ponderado (lib/trabajo-practico.ts).
 * Sólo el dueño de la materia; la IA va al tope `autodidacta` del alumno, como el cuestionario.
 */
const esquema = z.discriminatedUnion('accion', [
  z.object({ accion: z.literal('generar'), temas: z.array(z.string()).min(1).max(60), tipoDeTrabajo: z.enum(TIPOS_DE_TRABAJO).optional() }),
  z.object({ accion: z.literal('corregir'), consignas: z.array(z.unknown()).min(2).max(4), respuestas: z.array(z.unknown()).max(4), firma: z.string().max(200), emitidoEn: z.number() }),
])

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id)
  // BV5 · Una cuenta pasa siempre; un invitado solo con su materia del portal (sin pase: el tope de la IA es `autodidacta.guest`).
  const quien = await viewerParaMateriaDe(await getViewer(), id)
  if (!quien) return NextResponse.json({ error: T.necesitasEntrar }, { status: 401 })
  const { viewer } = quien
  const esInvitado = quien.portal !== null
  const datos = esquema.safeParse(await req.json().catch(() => null))
  if (!esIdDeLaBase(id) || !datos.success) return NextResponse.json({ error: T.pedidoInvalido }, { status: 400 })

  try {
    // Sólo el dueño: leerMateriaPersonal es null si no es suya (o no es personal).
    const materia = await leerMateriaPersonal(viewer.id, id, new Date(), { invitado: esInvitado })
    if (!materia) return NextResponse.json({ error: AUTODIDACTA.materiaAjena }, { status: 403 })
    const temasDelPrograma = materia.unidades.flatMap((u) => u.topics.map((t) => t.name))
    const pedido = datos.data

    if (pedido.accion === 'generar') {
      const normal = sinTildesYEspacios
      const delPrograma = new Map(temasDelPrograma.map((t) => [normal(t), t]))
      const temas = limpiarTemas(pedido.temas).flatMap((t) => delPrograma.get(normal(t)) ?? [])
      if (temas.length === 0) return NextResponse.json({ error: T.pedidoInvalido }, { status: 400 })
      // COM5 · Con el tope prendido el TP no es parte del básico del invitado del portal: pide el pase, antes del guard.
      // Una cuenta sigue como hoy (hace el TP con su cupo). PARA REVISAR CON MAURO: si el TP entra o no al básico de la cuenta.
      if (esInvitado && materia.acceso.basico) {
        return NextResponse.json({ error: seVendeElPase(materia.ofertas) ? AUTODIDACTA.topeDelBasico.trabajoPractico : AUTODIDACTA.topeDelBasico.trabajoPracticoSinPase, codigo: 'pase', pase: true, motivo: 'tope_basico', renuevaEl: materia.acceso.basico.renuevaEl }, { status: 402 })
      }
      if (!esInvitado && !puedeGenerar(materia.acceso, 'practica')) return NextResponse.json({ error: seVendeElPase(materia.ofertas) ? AUTODIDACTA.paseNecesario : AUTODIDACTA.sinCupoSinPase, codigo: 'pase', pase: true }, { status: 402 })
      const guard = await guardAiCall({ bucket: 'autodidacta', uso: 'rubrica_ensayo', nivel: 'Superior' })
      if (!guard.ok) return guard.response
      const usos: (AiSdkUsage | undefined)[] = []
      let cerrado = false
      try {
        const consignas = await generarConsignas({ materia: materia.nombre, area: materia.area, temas, tipoDeTrabajo: tipoDeTrabajoDelPedido(pedido.tipoDeTrabajo), onUsage: (u) => usos.push(u), alRespaldo: guard.alRespaldo })
        await guard.finish(sumUsage(...usos))
        cerrado = true
        if (!consignas) return NextResponse.json({ error: T.noSePudoArmar }, { status: 409 })
        const emitidoEn = Date.now()
        const firma = await firmar(contenidoFirmado(viewer.id, id, consignas, emitidoEn))
        // C485 · La práctica se cuenta al final, con todo armado y firmado: si algo falla antes, «Probar de nuevo» no cuenta dos.
        await registrarUso(viewer.id, id, 'practica')
        return NextResponse.json({ consignas, firma, emitidoEn })
      } catch (error) {
        if (!cerrado) await guard.fail(sumUsage(...usos))
        throw error
      }
    }

    const consignas = consignasDelPedido(pedido.consignas, temasDelPrograma)
    if (!consignas) return NextResponse.json({ error: T.pedidoInvalido }, { status: 400 })
    if (!vigente(pedido.emitidoEn)) return NextResponse.json({ error: T.consignasVencidas }, { status: 400 })
    if (!(await verificar(contenidoFirmado(viewer.id, id, consignas, pedido.emitidoEn), pedido.firma))) return NextResponse.json({ error: T.consignasInvalidas }, { status: 400 })
    const revisadas = revisarRespuestas(consignas, pedido.respuestas)
    if (!revisadas.respuestas) {
      return NextResponse.json({ error: revisadas.problema === 'larga' ? T.respuestaLarga : revisadas.problema === 'corta' ? T.respuestaCorta : T.faltanRespuestas, consignaId: revisadas.consignaId }, { status: 400 })
    }
    // CQ3 (D5) · Se reserva la entrega ANTES de la IA: la firma vale 7 días y corrige una sola vez (clave primaria: atómico, sin leer y escribir).
    const reserva = await reservarEntrega(viewer.id, id, pedido.emitidoEn)
    if (reserva === 'ya_entregado') return NextResponse.json({ error: T.yaEntregado, entregado: true, codigo: 'ya_entregado' }, { status: 409 })
    // Reservada hace poco (otra pestaña, doble envío o una función que sigue corrigiendo): 409 distinto, el cliente conserva el borrador.
    if (reserva === 'corrigiendo') return NextResponse.json({ error: T.entregaEnCurso, codigo: 'corrigiendo' }, { status: 409 })
    // Sin la 078 no se recuerda qué se entregó: la firma no se puede alargar y vale 24 h, como antes.
    if (reserva === 'sin_tabla' && !vigente(pedido.emitidoEn, Date.now(), VIGENCIA_SIN_REVOCAR_MS)) return NextResponse.json({ error: T.consignasVencidasSinRegistro }, { status: 400 })
    // La fila se libera solo si la IA no devolvió nada (tope, falla o error): la alumna reintenta con lo que escribió.
    let liberar = reserva === 'reservada'
    try {
      const guard = await guardAiCall({ bucket: 'autodidacta', uso: 'ensayo', nivel: 'Superior' })
      if (!guard.ok) return guard.response
      const usos: (AiSdkUsage | undefined)[] = []
      let cerrado = false
      try {
        const correcciones = await corregirRespuestas({ materia: materia.nombre, area: materia.area, consignas, respuestas: revisadas.respuestas, onUsage: (u) => usos.push(u), alRespaldo: guard.alRespaldo })
        if (correcciones) liberar = false
        await guard.finish(sumUsage(...usos))
        cerrado = true
        if (!correcciones) return NextResponse.json({ error: T.noSePudoCorregir }, { status: 502 })
        const porTema = porTemaDelTP(correcciones)
        // La corrección ya salió: la fila pasa a «corregida» (ya no se retoma) y el progreso es secundario.
        if (reserva === 'reservada') await marcarCorregida(viewer.id, id, pedido.emitidoEn)
        try {
          if ((await guardarResultado(viewer.id, id, 'practica', porTema, null)) === 'ilegible') {
            captureRouteFailure(new Error('autodidacta: resultado del TP rechazado'), { endpoint: '/api/autodidacta/[id]/trabajo-practico', status: 400, operation: 'ilegible', detalle: { temas: porTema.length } })
          }
        } catch (errorDelProgreso) {
          // La alumna recibe su corrección igual: un 500 acá le haría perder lo que la IA ya devolvió (y la fila ya está tomada).
          captureRouteFailure(errorDelProgreso, { endpoint: '/api/autodidacta/[id]/trabajo-practico', operation: 'guardarResultado' })
        }
        return NextResponse.json({ correcciones, porTema })
      } catch (error) {
        if (!cerrado) await guard.fail(sumUsage(...usos))
        throw error
      }
    } finally {
      if (liberar) await liberarEntrega(viewer.id, id, pedido.emitidoEn)
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]/trabajo-practico', operation: 'POST' })
    return NextResponse.json({ error: datos.data.accion === 'generar' ? T.noSePudoArmar : T.noSePudoCorregir }, { status: 500 })
  }
}
