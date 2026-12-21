/**
 * LS438 · Un id fijo en un componente que se muestra dos veces en la misma pantalla rompe `label for`, `aria-describedby`
 * y los saltos. Reglas:
 *  1. Un `id`, `htmlFor` o `aria-*` con texto literal solo puede estar en un archivo de la lista de abajo (cada uno con su motivo)
 *     o en una `page.tsx`/`layout.tsx` (una por ruta). Un archivo nuevo con ids literales falla hasta que se decida: `useId()` si el
 *     componente puede aparecer dos veces; esta lista, con motivo, si es único por diseño.
 *  2. Ningún id literal va dentro de un `.map(...)`: ahí se repite por definición.
 *  3. Los ids literales de distintos archivos no se pisan, salvo `contenido` (cada layout tiene el suyo y nunca conviven).
 *  4. Una referencia literal (`htmlFor`, `aria-*`) apunta a un id definido en el mismo archivo.
 * Lo que sí cambió en LS438: `NumericInput` (el campo de respuesta numérica; la revisión del docente muestra varias preguntas juntas).
 */
import { describe, expect, it } from 'vitest'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { idsLiterales } from './lib/ids'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')

function fuentes(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre.startsWith('.')) continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) fuentes(ruta, salida)
    else if (nombre.endsWith('.tsx') && !/\.test\./.test(nombre)) salida.push(ruta)
  }
  return salida
}

const UNICO_EN_LA_PAGINA = 'sección o campo que su página monta una sola vez'
const UNICO_EN_EL_PANEL = 'sección del panel del docente: el panel monta una sola'
const UNICO_EN_ADMIN = 'sección de una pantalla de administración: una por pantalla'
const UNICO_EN_EL_DIALOGO = 'dialogo o formulario que se abre de a uno; el id va con su único campo'
const UNICO_EN_EL_ASISTENTE = 'paso del asistente de temario: un asistente a la vez, un paso a la vez'

/** Archivos con ids literales que no son `page.tsx` ni `layout.tsx`, y por qué son únicos. */
const UNICOS: Record<string, string> = {
  'app/(app)/history/historial-cliente.tsx': 'sección de la pantalla de historial, que se monta una vez',
  'components/admin/alumnos-del-programa.tsx': UNICO_EN_ADMIN,
  'components/admin/compartir-programa.tsx': UNICO_EN_ADMIN,
  'components/admin/docentes-sobre-el-tope.tsx': UNICO_EN_ADMIN,
  'components/admin/embudo-por-angulo.tsx': UNICO_EN_ADMIN,
  'components/admin/gasto-anuncios.tsx': UNICO_EN_ADMIN,
  'components/admin/gasto-ia.tsx': UNICO_EN_ADMIN,
  'components/admin/links-por-canal.tsx': UNICO_EN_ADMIN,
  'components/admin/topes-por-plan.tsx': UNICO_EN_ADMIN,
  'components/alumno/mis-aulas.tsx': 'la pantalla «Mis aulas» se monta una vez (el campo del código de grupo y el aviso de práctica sin nota; los usan tests y e2e por id)',
  'components/alumno/progreso/dominio-por-tema.tsx': UNICO_EN_LA_PAGINA,
  'components/alumno/progreso/progreso-por-tema.tsx': UNICO_EN_LA_PAGINA,
  'components/alumno/repasar-hoy.tsx': 'un repaso por pantalla (las ramas de autodidacta/[id] son excluyentes)',
  'components/alumno/temas-de-tu-profe.tsx': UNICO_EN_LA_PAGINA,
  'components/autodidacta/como-te-fue.tsx': '«¿Cómo te fue?» se monta una vez por materia; `#como-te-fue` es el ancla de «Contar cómo me fue» de la lista (CJ2)',
  'components/alumno/ya-lo-dominas.tsx': UNICO_EN_LA_PAGINA,
  'components/autodidacta/mensaje-de-progreso.tsx': UNICO_EN_LA_PAGINA,
  'components/autodidacta/progreso-por-unidad.tsx': UNICO_EN_LA_PAGINA,
  'components/autodidacta/trabajo-practico.tsx': UNICO_EN_LA_PAGINA,
  'app/(app)/autodidacta/autodidacta-cliente.tsx': 'la pantalla de Me preparo solo, movida desde su page.tsx en CH7b: los mismos ids, uno por pantalla',
  'components/caparazon/caparazon.tsx': '`#contenido` es el destino del salto «Ir al contenido»: uno por pantalla (cada layout tiene el suyo)',
  'components/docente/cortas-para-revisar.tsx': UNICO_EN_LA_PAGINA,
  'components/institucion/seguimiento/sugerir-al-curso.tsx': '«Sugerir temas» se monta una vez por seguimiento de curso; `#sugerir` es el ancla de «Sugerir de nuevo» (CR2)',
  'components/profes/pagina-profes.tsx': 'el cuerpo de /profes: lo monta una sola vez cada página (la de siempre o una de sus tres variantes por ángulo)',
  'components/docente/esta-semana.tsx': UNICO_EN_EL_PANEL,
  'components/docente/estado-del-plan.tsx': UNICO_EN_EL_PANEL,
  'components/docente/ficha-alumno.tsx': 'la ficha de un alumno es una pantalla; `ficha-prepara` también lo usa compartir-informe (ancla)',
  'components/docente/grupo/practica-de-invitados.tsx': 'una por grupo y por pantalla; las dos apariciones son ramas excluyentes',
  'components/docente/grupo/temas-de-practica.tsx': UNICO_EN_LA_PAGINA,
  'components/docente/importar-de-moodle.tsx': UNICO_EN_EL_DIALOGO,
  'components/docente/inicio-del-docente.tsx': UNICO_EN_EL_PANEL,
  'components/docente/mandar-a-un-alumno.tsx': UNICO_EN_EL_DIALOGO,
  'components/docente/mis-grupos.tsx': UNICO_EN_EL_PANEL,
  'components/docente/panel-del-docente.tsx': UNICO_EN_EL_PANEL,
  'components/docente/primeros-pasos.tsx': UNICO_EN_EL_PANEL,
  'components/docente/recomendar.tsx': UNICO_EN_EL_PANEL,
  'components/docente/revisar-cuestionario.tsx': 'una revisión por pantalla (nombre de la tarea y detalle de «Probar»)',
  'components/docente/seccion-diagnostico.tsx': 'una sección de diagnóstico por ficha (de alumno o de invitación, nunca las dos)',
  'components/docente/tarjeta-del-lunes.tsx': UNICO_EN_EL_PANEL,
  'components/docente/traer-de-examen-viejo.tsx': UNICO_EN_EL_DIALOGO,
  'components/entrada/ingreso-con-email.tsx': 'el ingreso con mail es una sola vez, en /sign-in (lo buscan e2e y tests por id)',
  'components/entrada/marco-de-entrada.tsx': '`#contenido`: destino del salto de las pantallas de entrada',
  'components/institucion/gestion-de-la-institucion.tsx': UNICO_EN_LA_PAGINA,
  'components/institucion/invitar-docente.tsx': UNICO_EN_LA_PAGINA,
  'components/muestra/cuestionario-de-muestra.tsx': UNICO_EN_LA_PAGINA,
  'components/pagos/resumen-de-pago.tsx': 'un resumen de pago por pantalla (/precios/pagar, o el muro del tercer alumno, no a la vez)',
  'components/program-file-import.tsx': 'una carga de programa por asistente (lo buscan e2e y tests por id)',
  'components/publico/pixel-de-meta.tsx': 'un solo script de píxel en toda la app (el id evita cargarlo dos veces)',
  'components/pwa/ofrecer-instalar.tsx': 'un ofrecimiento por pantalla de resultados',
  'components/quiz-mode-dialog.tsx': UNICO_EN_EL_DIALOGO,
  'components/temario/paso-como-das.tsx': UNICO_EN_EL_ASISTENTE,
  'components/temario/paso-materia.tsx': UNICO_EN_EL_ASISTENTE,
  'components/temario/paso-nivel.tsx': UNICO_EN_EL_ASISTENTE,
  'components/temario/seccion-plan-oficial.tsx': UNICO_EN_EL_ASISTENTE,
}

const esDeRuta = (rel: string) => /^app\/.*\/(page|layout)\.tsx$/.test(rel)

const TODOS = [...fuentes(join(RAIZ, 'app')), ...fuentes(join(RAIZ, 'components'))].map((f) => {
  const rel = f.slice(RAIZ.length + 1).replace(/\\/g, '/')
  return { rel, ids: idsLiterales(leerFuente(f), rel) }
})
const CON_IDS = TODOS.filter((f) => f.ids.length > 0)

describe('LS438 · analizador (autotest)', () => {
  it('ve el id, la referencia y el condicional; ignora lo armado con useId, con ${}, con una función o en una comparación', () => {
    // '#{' hace de '${' para no interpolar en el texto de ejemplo.
    const codigo = [
      'const a = <>',
      '<label htmlFor="x" /><input id="x" aria-describedby={e ? "err" : "ayuda"} />',
      '<p id={`#{u}-a`} /><p id={u} />',
      "<i aria-describedby={estado === 'a' ? `#{u}-b` : [u, 'z'].join(' ')} />",
      '</>',
    ].join('')
    const r = idsLiterales(codigo.replaceAll('#{', '$' + '{'))
    expect(r.map((x) => `${x.atributo}=${x.valor}`)).toEqual(['htmlFor=x', 'id=x', 'aria-describedby=err', 'aria-describedby=ayuda'])
  })
  it('marca el id literal dentro de un .map', () => {
    expect(idsLiterales('const a = xs.map((x) => <li id="fijo" key={x} />)').map((x) => x.enLista)).toEqual([true])
    expect(idsLiterales('const a = <li id="fijo" />').map((x) => x.enLista)).toEqual([false])
  })
})

describe('LS438 · ids literales', () => {
  it('solo en páginas, layouts o archivos de la lista con motivo', () => {
    const sinDecidir = CON_IDS.filter((f) => !esDeRuta(f.rel) && !(f.rel in UNICOS)).map((f) => f.rel)
    expect(sinDecidir, 'ids literales en un componente nuevo: useId() si puede repetirse, o la lista UNICOS con su motivo').toEqual([])
  })

  it('la lista no tiene archivos que ya no usan ids literales', () => {
    const vivos = new Set(CON_IDS.map((f) => f.rel))
    expect(Object.keys(UNICOS).filter((r) => !vivos.has(r))).toEqual([])
  })

  it('ningún id literal está dentro de un .map', () => {
    const malos = CON_IDS.flatMap((f) => f.ids.filter((i) => i.enLista).map((i) => `${f.rel}:${i.linea} ${i.atributo}="${i.valor}"`))
    expect(malos).toEqual([])
  })

  it('un mismo id literal no se define en dos archivos (salvo #contenido, uno por layout)', () => {
    const donde = new Map<string, Set<string>>()
    for (const f of CON_IDS) for (const i of f.ids) if (i.atributo === 'id') (donde.get(i.valor) ?? donde.set(i.valor, new Set()).get(i.valor)!).add(f.rel)
    const repetidos = [...donde].filter(([valor, archivos]) => valor !== 'contenido' && archivos.size > 1).map(([valor, archivos]) => `${valor}: ${[...archivos].join(', ')}`)
    expect(repetidos).toEqual([])
  })

  it('una referencia literal apunta a un id definido en el mismo archivo', () => {
    const huerfanas: string[] = []
    for (const f of CON_IDS) {
      const definidos = new Set(f.ids.filter((i) => i.atributo === 'id').map((i) => i.valor))
      for (const i of f.ids) if (i.atributo !== 'id' && !definidos.has(i.valor)) huerfanas.push(`${f.rel}:${i.linea} ${i.atributo}="${i.valor}"`)
    }
    expect(huerfanas).toEqual([])
  })
})
