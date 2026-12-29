import Link from 'next/link'
import { notFound } from 'next/navigation'
import { TITULOS } from '@/lib/textos'
import { tituloDeAdmin } from '@/lib/titulos'
import { Boton } from '@/components/sistema/boton'
import { EditorDePrograma } from '@/components/admin/editor-de-programa'
import type { CodigoDeDescuento } from '@/lib/codigos-descuento'
import { getAdminViewer } from '@/lib/auth-session'
import { listarCodigos } from '@/lib/codigos-descuento-server'
import { cursosAbiertosPorPrograma } from '@/lib/cerrar-cursos-server'
import { obtenerPrograma } from '@/lib/programas-compartidos-server'
import { headers } from 'next/headers'
import { urlDelPedido } from '@/lib/sitio'
import { PROGRAMAS_ADMIN as T } from '@/lib/textos'
import { portalGlobalActivo } from '@/lib/portal-institucion'
import { portalDelPrograma } from '@/lib/portal-institucion-server'
import { captureRouteFailure } from '@/lib/observability'
import { CLAVE_DEL_PEDIDO, fechaCorta, leerMarca } from '@/lib/pedido-de-materia'
import { avisoAlPublicar } from '@/lib/aviso-del-pedido-server'
import { BancoDelPrograma } from '@/components/admin/banco-del-programa'
import { dailyBudgetUsd, readDailySpend } from '@/lib/ai-usage'
import { idModeloPara } from '@/lib/modelos-ia'
import { armarVistaDelBanco, temasDelPrograma } from '@/lib/programas-compartidos-banco'
import {
  ultimosLotesDelPrograma,
  type UltimoLote,
  bancoDelProgramaPrendido,
  costosDelBanco,
  institucionDelPrograma,
  preguntasActivasDelPrograma,
  preguntasRetiradasDelPrograma,
  stockCompletoDelPrograma,
  tieneLa080,
  topeDelLote,
} from '@/lib/programas-compartidos-banco-server'
import type { ProgramaCompartido } from '@/lib/programas-compartidos-server'

export const metadata = { title: tituloDeAdmin(TITULOS.adminPrograma) }

export const dynamic = 'force-dynamic'

/** Solo lo que hace falta para validar (sin los nombres de quienes los usaron). */
async function leerCodigos(): Promise<CodigoDeDescuento[] | null> {
  try {
    const lista = await listarCodigos()
    return Array.isArray(lista) ? lista.map(({ creadoPor: _p, creadoEl: _c, usos: _u, ...codigo }) => codigo) : null
  } catch {
    return null
  }
}

/** L9-1 · A cada unidad (por su número) le toca el más nuevo entre su lote y el del programa entero. */
function lotesPorUnidad(temario: unknown, lotes: UltimoLote[]): Record<number, UltimoLote> {
  const claves = [...new Set(temasDelPrograma(temario).map((t) => t.unidadClave))]
  const porUnidad: Record<number, UltimoLote> = {}
  claves.forEach((clave, i) => {
    const [ultimo] = lotes.filter((l) => l.unidadClave === clave || l.unidadClave === null).sort((a, b) => b.empezadoEl.localeCompare(a.empezadoEl))
    if (ultimo) porUnidad[i + 1] = ultimo
  })
  return porUnidad
}

/**
 * COM2g · «Banco de preguntas»: solo con el programa de un instituto, la 080 y MAESTRIA_BANCO_DEL_PROGRAMA=1. Sin la variable del
 * tope muestra el stock y no el botón de armar. Si algo de la lectura falla, la página se arma igual, sin la sección.
 */
async function seccionDelBanco(programa: ProgramaCompartido) {
  if (!bancoDelProgramaPrendido()) return null
  try {
    if (!(await tieneLa080())) return null
    if ((await institucionDelPrograma(programa.id)) === null) return null
    const tope = topeDelLote()
    const [stock, preguntas, retiradas, costos, gasto, lotes] = await Promise.all([
      stockCompletoDelPrograma(programa.id),
      preguntasActivasDelPrograma(programa.id),
      preguntasRetiradasDelPrograma(programa.id),
      tope === null ? null : costosDelBanco({ generacion: idModeloPara('generar_cuestionario'), verificador: idModeloPara('verificar_pregunta') }, programa.id),
      tope === null ? null : readDailySpend().catch(() => null),
      // Si no se puede leer, la sección se arma igual.
      ultimosLotesDelPrograma(programa.id).catch((): UltimoLote[] => []),
    ])
    const vista = armarVistaDelBanco({ temario: programa.temario, stock, preguntas, retiradas, costos })
    return (
      <BancoDelPrograma
        programaClave={programa.slug ?? String(programa.id)}
        programaNombre={programa.nombre}
        unidades={vista.unidades}
        sinTema={vista.sinTema}
        tope={tope}
        gastadoHoyUsd={gasto?.totalUsd ?? null}
        topeDiarioUsd={dailyBudgetUsd()}
        lotes={lotesPorUnidad(programa.temario, lotes)}
        corriendoDesde={lotes.find((l) => l.estado === 'corriendo')?.empezadoEl ?? null}
      />
    )
  } catch {
    return null
  }
}

/**
 * BR1 · /admin/programas/[clave]: el editor de un programa (clave: el slug, o el id mientras es borrador).
 * Los números de los alumnos que entraron por el link (BR3) se suman acá más adelante.
 */
export default async function ProgramaAdminPage({ params }: { params: Promise<{ clave: string }> }) {
  // Como el resto de /admin: quien no es admin no ve ni que la página existe.
  if (!(await getAdminViewer())) notFound()
  // El link se arma con el origen de esta misma página (en staging abre en staging, no en producción);
  // con NEXT_PUBLIC_SITE_URL cargada manda el dominio propio. Un host no confiable cae al del sitio.
  const base = urlDelPedido(new Request('http://localhost/', { headers: await headers() }))
  const programa = await obtenerPrograma((await params).clave)
  if (programa === 'sin_migracion') {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8">
        <p className="cuerpo-s text-flojo">{T.faltaMigracion}</p>
      </div>
    )
  }
  if (!programa) notFound()
  // BR11 · Para decirle a Mauro, al escribir el código, si existe y de cuánto es. Sin migración o con un error, la línea no aparece.
  const codigos = await leerCodigos()
  const banco = await seccionDelBanco(programa)
  // L19-d · Si no se puede saber (sin la 074 o falla la lectura), la página va sin la línea.
  // La falta de la 074 no llega acá (devuelve null): lo que se atrapa es una falla real y se registra.
  const asignacion = await portalDelPrograma(programa.id).catch((error: unknown) => {
    captureRouteFailure(error, { endpoint: '/admin/programas/[clave]', operation: 'portal-del-programa' })
    return null
  })
  // L37-a (C509): para avisar al archivar. L37-d (C519): si la lectura falla va null (el diálogo lo avisa sin número) y se registra.
  const abiertos = await cursosAbiertosPorPrograma([programa.id]).catch((error: unknown) => {
    captureRouteFailure(error, { endpoint: '/admin/programas/[clave]', operation: 'cursos-abiertos' })
    return null
  })
  const instituto = asignacion?.instituto ?? null
  const portal = instituto ? { nombre: instituto.nombre, visible: instituto.portalActivo && portalGlobalActivo() } : null
  // L39-b (C528) · Publicado, ya no es un pedido pendiente.
  const pedido = programa.estado === 'borrador' ? leerMarca(programa.perfil) : null
  // L57 (C685) · El email de antes de la 083 está en la marca.
  const aviso = pedido ? await avisoAlPublicar(programa.id, Boolean((programa.perfil as Record<string, { email?: unknown }>)[CLAVE_DEL_PEDIDO]?.email)) : null

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 md:py-10">
      <header className="space-y-2">
        <Link href="/admin/programas" className="nota inline-flex min-h-11 items-center font-semibold text-accion hover:underline">
          {T.editor.volver}
        </Link>
        <h1 className="titulo-l text-texto">{programa.nombre}</h1>
        {pedido && (
          <p className="cuerpo-s font-semibold text-texto" data-pedido-de-alumno>
            {T.editor.pedidoDeAlumno(fechaCorta(pedido.fecha), pedido.anio)}
          </p>
        )}
        {aviso && (
          <p className="cuerpo-s text-texto-suave" data-aviso-del-pedido>
            {aviso === 'se_manda' ? T.editor.avisoDelPedido.seManda : T.editor.avisoDelPedido.sinAviso}
          </p>
        )}
        {banco && (
          <a href="#banco-de-preguntas" className="nota flex min-h-11 w-fit items-center font-semibold text-accion hover:underline">
            {T.editor.irAlBanco}
          </a>
        )}
        {asignacion && (
          <p className="cuerpo-s break-words text-texto-suave" data-portal-del-programa>
            {!portal
              ? T.portal.sinInstituto
              : !portal.visible
                ? T.portal.apagado(portal.nombre)
                : programa.estado === 'publicado'
                  ? T.portal.seVe(portal.nombre)
                  : T.portal.sinPublicar(portal.nombre)}{' '}
            <Link
              href={instituto ? `/admin/instituciones/${instituto.id}` : '/admin/instituciones'}
              className="inline-flex min-h-11 max-w-full items-center font-semibold text-accion [overflow-wrap:anywhere] hover:underline"
            >
              {instituto ? T.portal.ver(instituto.nombre) : T.portal.asignar}
            </Link>
          </p>
        )}
        {programa.estado !== 'borrador' && (
          <div>
            <Boton asChild variante="secundario">
              <Link href={`/admin/programas/${programa.slug ?? programa.id}/alumnos`}>{T.editor.alumnosYNumeros}</Link>
            </Boton>
          </div>
        )}
      </header>
      <EditorDePrograma
        base={base}
        codigos={codigos}
        portal={portal}
        cursosAbiertos={abiertos === null ? null : (abiertos[programa.id] ?? 0)}
        programa={{
          id: programa.id,
          slug: programa.slug,
          estado: programa.estado,
          nombre: programa.nombre,
          carrera: programa.carrera,
          anio: programa.anio,
          nivel: programa.nivel,
          archivoNombre: programa.archivoNombre,
          version: programa.version,
          temario: programa.temario,
        }}
      />
      {banco}
    </div>
  )
}
