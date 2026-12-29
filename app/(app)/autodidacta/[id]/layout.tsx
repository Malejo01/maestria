import { cache, type ReactNode } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cookies } from 'next/headers'
import { cambiosDeLaPractica, fotoDeCookie, fotoDeNiveles, nombreDeCookieDeFoto, type CambioDeTema } from '@/lib/autodidacta-progreso'
import { getViewer } from '@/lib/auth-session'
import { diasHastaElExamen, examenYaPaso } from '@/lib/autodidacta'
import { viewerParaMateriaDe } from '@/lib/portal-materia-server'
import { idPositivoDeRuta } from '@/lib/id-valido'
import { leerMateriaPersonal } from '@/lib/autodidacta-server'
import { paraRepasarHoy } from '@/lib/repaso-server'
import { cursosDisponibles } from '@/lib/cursos-institucion-server'
import { leerCursoDeLaMateria, type CursoDeLaMateria } from '@/lib/curso-de-la-materia-server'
import { hayEncuestaPendiente } from '@/lib/opiniones-server'
import { PRACTICAS_PARA_LA_ENCUESTA } from '@/lib/opiniones'
import type { Question } from '@/lib/types'
import { captureRouteFailure } from '@/lib/observability'
import { MateriaInicialProvider } from '@/components/autodidacta/materia-inicial'
import { TITULOS } from '@/lib/textos'
import { tituloConNombre } from '@/lib/titulos'

export const dynamic = 'force-dynamic'

/**
 * La materia del que mira, leída una sola vez por pedido (el título y la pantalla la usan). `materia` es null si no hay sesión
 * propia, el id no sirve o falla. LS458 · `noExiste` es true solo cuando alguien con cuenta pidió un id mal formado o una materia
 * que la lectura no devuelve (no existe o es de otra persona: para la lectura es lo mismo); una lectura que falla NO es «no existe».
 */
const materiaDeQuienMira = cache(async (idDeLaRuta: string): Promise<{ materia: Awaited<ReturnType<typeof leerMateriaPersonal>>; noExiste: boolean }> => {
  try {
    const viewer = await getViewer()
    if (viewer) {
      const id = idPositivoDeRuta(idDeLaRuta)
      if (id === null) return { materia: null, noExiste: true }
      // BV5 · Una cuenta pasa siempre; un invitado solo con su materia del portal (con otra cosa es la 404 de siempre).
      const quien = await viewerParaMateriaDe(viewer, id)
      if (!quien) return { materia: null, noExiste: true }
      const materia = await leerMateriaPersonal(viewer.id, id, new Date(), { invitado: quien.portal !== null })
      return { materia, noExiste: materia === null }
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/autodidacta/[id]', operation: 'lectura-inicial' })
  }
  return { materia: null, noExiste: false }
})

/**
 * CI5 · Lo que la pantalla de la materia, que es de cliente, pedía al abrir y empujaba lo de abajo al llegar: lo que toca repasar hoy
 * (solo con resultados: es cuando la pantalla dibuja la tarjeta; CW3: también en el portal, para el invitado) y si le toca la encuesta de la 2.ª práctica. Cada lectura es
 * opcional: si no corresponde o falla, queda undefined y la tarjeta lo pide sola, como siempre.
 */
const falla = (operation: string) => (error: unknown) => {
  captureRouteFailure(error, { endpoint: '/autodidacta/[id]', operation })
  return undefined
}

/** La encuesta no necesita la materia (solo el id): se pregunta a la vez que se lee la materia, para no sumar una espera. */
async function encuestaPendienteDe(idDeLaRuta: string): Promise<boolean | undefined> {
  const id = idPositivoDeRuta(idDeLaRuta)
  const viewer = await getViewer().catch(() => null)
  if (id === null || !viewer || viewer.isGuest) return undefined
  try {
    const pendiente = await hayEncuestaPendiente(viewer.id, id, 'segunda_practica')
    return typeof pendiente === 'boolean' ? pendiente : undefined
  } catch (error) {
    return falla('lectura-inicial-encuesta')(error)
  }
}

/**
 * L41 (C537) · La encuesta del examen, solo con la fecha ya pasada (y sin portal: ahí no se dibuja). La pedía el navegador y al llegar
 * empujaba la pantalla. Sin dato o con falla, undefined y la tarjeta la pide sola.
 */
async function encuestaDelExamen(materia: Awaited<ReturnType<typeof leerMateriaPersonal>>): Promise<boolean | undefined> {
  if (!materia || materia.portal || !materia.fechaExamen || !examenYaPaso(diasHastaElExamen(new Date(), materia.fechaExamen))) return undefined
  const viewer = await getViewer().catch(() => null)
  if (!viewer || viewer.isGuest) return undefined
  try {
    const pendiente = await hayEncuestaPendiente(viewer.id, materia.id, 'post_examen')
    return typeof pendiente === 'boolean' ? pendiente : undefined
  } catch (error) {
    return falla('lectura-inicial-encuesta-examen')(error)
  }
}

/**
 * CI8 · El curso de la materia (la tarjeta «Compartir con tu docente»), que la pantalla pedía por fetch y al llegar empujaba todo. Solo
 * cuentas y con los cursos disponibles; se lee a la vez que la materia. Sin dato o con falla, undefined y la tarjeta lo pide sola.
 */
async function cursoDeLaMateria(idDeLaRuta: string): Promise<CursoDeLaMateria | undefined> {
  const id = idPositivoDeRuta(idDeLaRuta)
  const viewer = await getViewer().catch(() => null)
  if (id === null || !viewer || viewer.isGuest) return undefined
  try {
    if (!(await cursosDisponibles())) return undefined
    return (await leerCursoDeLaMateria(viewer.id, id)) ?? undefined
  } catch (error) {
    return falla('lectura-inicial-curso')(error)
  }
}

async function repasoDeHoy(materia: Awaited<ReturnType<typeof leerMateriaPersonal>>): Promise<Question[] | undefined> {
  if (!materia || !(materia.hizoDiagnostico || materia.resultados > 0)) return undefined
  const viewer = await getViewer().catch(() => null)
  if (!viewer) return undefined
  try {
    return await paraRepasarHoy(viewer.id, materia.nombre)
  } catch (error) {
    return falla('lectura-inicial-repaso')(error)
  }
}

/** P3-18 · «Qué cambió» en el primer HTML, con la foto de antes que el navegador dejó en una cookie; sin ella, lo resuelve la pantalla. */
async function cambiosDesdeLaCookie(materia: Awaited<ReturnType<typeof leerMateriaPersonal>>): Promise<CambioDeTema[] | undefined> {
  if (!materia) return undefined
  try {
    const valor = (await cookies()).get(nombreDeCookieDeFoto(materia.id))?.value
    if (!valor) return undefined
    const despues = fotoDeNiveles(materia.estados)
    return cambiosDeLaPractica(fotoDeCookie(valor, despues), despues, materia.resultados) ?? undefined
  } catch (error) {
    return falla('lectura-inicial-cambios')(error)
  }
}

/** LS364 · El nombre de la materia en la pestaña, solo para su dueño (la lectura ya verifica de quién es); si no, «Mi materia». */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { materia } = await materiaDeQuienMira((await params).id)
  return { title: tituloConNombre(materia?.nombre, TITULOS.materiaPropia) }
}

/**
 * BL4: lee la materia en el servidor (la misma lectura de `GET /api/autodidacta/[id]`, que
 * ya verifica que la materia sea de quien mira) y se la pasa a la pantalla. Si no hay
 * sesión, el id no es válido, la materia no existe o la lectura falla, no pasa nada:
 * la pantalla la pide desde el navegador como siempre y muestra el error de siempre.
 */
export default async function MateriaLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const idDeLaRuta = (await params).id
  const [{ materia, noExiste }, encuestaLeida, cursoLeido] = await Promise.all([materiaDeQuienMira(idDeLaRuta), encuestaPendienteDe(idDeLaRuta), cursoDeLaMateria(idDeLaRuta)])
  // LS458 · Una materia que no existe o es de otra persona es la 404 de siempre (la misma para las dos), con la barra.
  if (noExiste) notFound()
  const [repaso, cambios, delExamen] = await Promise.all([repasoDeHoy(materia), cambiosDesdeLaCookie(materia), encuestaDelExamen(materia)])
  // La encuesta solo se dibuja con 2 prácticas o más (y sin portal): con menos, la pantalla ni la monta.
  const encuesta = materia && !materia.portal && materia.practicas >= PRACTICAS_PARA_LA_ENCUESTA ? encuestaLeida : undefined
  // La tarjeta del curso no se dibuja en una materia del portal.
  const curso = materia && !materia.portal ? cursoLeido : undefined
  return (
    <MateriaInicialProvider materia={materia} repaso={repaso} encuesta={encuesta} encuestaDelExamen={delExamen} curso={curso} cambios={cambios}>
      {children}
    </MateriaInicialProvider>
  )
}
