import { describe, expect, it } from 'vitest'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { leerFuente } from './lib/fuente'

/**
 * LS404 · Cada `maxLength={N}` de una pantalla tiene su tope del lado del servidor.
 *
 * El `maxLength` lo frena el navegador; un pedido armado a mano pasa de largo. Esta guardia recorre `components/` y `app/` y
 * pide que cada `maxLength` esté en la tabla de abajo, con una de dos cosas:
 *  - `servidores`: dónde lo impone el servidor (el valor, leído del fuente, tiene que ser el mismo que el de la pantalla, y la
 *    ruta o la función que lo aplica tiene que seguir nombrándolo), o
 *  - `fuera`: por qué no hace falta (no se guarda, es un código que se valida a otra medida, es de admin...).
 * Un `maxLength` nuevo que no esté en la tabla rompe el test: se agrega la fila (y el tope del servidor) en el mismo cambio.
 */

const RAIZ = join(__dirname, '..')

/** Un valor numérico leído de un fuente: el primer grupo del patrón. */
type Valor = { archivo: string; patron: RegExp }
type Servidor = { campo: string; valor: Valor; aplicadoEn: { archivo: string; contiene: string } }
type Fila = { cuenta?: number; cliente?: number | Valor; servidores: Servidor[] } | { cuenta?: number; fuera: string }

const constante = (archivo: string, nombre: string): Valor => ({ archivo, patron: new RegExp(`(?:export )?const ${nombre}\\s*=\\s*(\\d[\\d_]*)`) })
const propiedad = (archivo: string, objeto: string, clave: string): Valor => ({
  archivo,
  patron: new RegExp(`const ${objeto}\\b[^=]*=\\s*\\{[^}]*?\\b${clave}:\\s*(\\d[\\d_]*)`),
})
const ADMIN = 'Pantalla de admin: sus rutas (/api/admin/**) tienen su propia validación y quedan fuera de LS404.'

const TABLA: Record<string, Fila> = {
  // ─── Cursos del instituto (BZ2) ────────────────────────────────────────────────
  'components/institucion/cursos-docente.tsx|LARGO_MAXIMO_NOMBRE_DE_CURSO': {
    cliente: constante('lib/cursos-institucion.ts', 'LARGO_MAXIMO_NOMBRE_DE_CURSO'),
    servidores: [{ campo: 'nombre del curso', valor: constante('lib/cursos-institucion.ts', 'LARGO_MAXIMO_NOMBRE_DE_CURSO'), aplicadoEn: { archivo: 'app/api/teacher/institucion/cursos/route.ts', contiene: '.max(LARGO_MAXIMO_NOMBRE_DE_CURSO)' } }],
  },
  // L62-6 · «¿Para quién es?» de las invitaciones de docente.
  'components/institucion/invitar-docente.tsx|LARGO_MAXIMO_PARA_QUIEN': {
    cliente: constante('lib/rotulo-de-invitacion.ts', 'LARGO_MAXIMO_PARA_QUIEN'),
    servidores: [{ campo: 'para quién es la invitación', valor: constante('lib/rotulo-de-invitacion.ts', 'LARGO_MAXIMO_PARA_QUIEN'), aplicadoEn: { archivo: 'lib/rotulo-de-invitacion.ts', contiene: 'textoSeguro({ max: LARGO_MAXIMO_PARA_QUIEN })' } }],
  },
  // CN2 · «Buscar por nombre» del seguimiento del curso: filtra en el cliente las filas que ya se ven.
  'components/institucion/cursos-de-la-coordinacion.tsx|80': { fuera: 'CP2 · Filtro de búsqueda de la coordinación: se aplica en el navegador sobre filas ya cargadas; no se manda ni se guarda.' },
  'components/institucion/seguimiento/seguimiento-del-curso.tsx|80': { fuera: 'Filtro de búsqueda del seguimiento del curso: se aplica en el navegador sobre filas ya cargadas; no se manda ni se guarda.' },
  // K20 · «Cargar a mano» un programa.
  'components/admin/cargar-a-mano.tsx|TOPE_NOMBRE_MATERIA': {
    cliente: constante('lib/programas-compartidos.ts', 'TOPE_NOMBRE_MATERIA'),
    servidores: [{ campo: 'nombre de la materia cargada a mano', valor: constante('lib/programas-compartidos.ts', 'TOPE_NOMBRE_MATERIA'), aplicadoEn: { archivo: 'lib/programas-compartidos.ts', contiene: 'nombre.length > TOPE_NOMBRE_MATERIA' } }],
  },
  // ─── Docente ───────────────────────────────────────────────────────────────
  'components/docente/agregar-alumno.tsx|80': {
    cuenta: 2,
    cliente: 80,
    servidores: [
      { campo: 'nombre del alumno', valor: constante('lib/agregar-alumno.ts', 'LARGO_MAXIMO_NOMBRE_DE_ALUMNO'), aplicadoEn: { archivo: 'lib/agregar-alumno.ts', contiene: 'LARGO_MAXIMO_NOMBRE_DE_ALUMNO || tieneControles' } },
      { campo: 'nombre de la materia nueva', valor: constante('lib/materia-pendiente.ts', 'LARGO_MAXIMO_NOMBRE_DE_MATERIA'), aplicadoEn: { archivo: 'lib/materia-pendiente.ts', contiene: 'LARGO_MAXIMO_NOMBRE_DE_MATERIA' } },
    ],
  },
  'components/docente/agregar-alumno.tsx|LARGO_MAXIMO_OTRO': {
    cliente: constante('lib/preparacion.ts', 'LARGO_MAXIMO_OTRO'),
    servidores: [{ campo: '«otro» de la preparación (alta)', valor: constante('lib/preparacion.ts', 'LARGO_MAXIMO_OTRO'), aplicadoEn: { archivo: 'lib/agregar-alumno.ts', contiene: 'LARGO_MAXIMO_OTRO' } }],
  },
  'components/docente/editor-preparacion.tsx|LARGO_MAXIMO_OTRO': {
    cliente: constante('lib/preparacion.ts', 'LARGO_MAXIMO_OTRO'),
    servidores: [{ campo: '«otro» de la preparación (ficha)', valor: constante('lib/preparacion.ts', 'LARGO_MAXIMO_OTRO'), aplicadoEn: { archivo: 'lib/fichas-server.ts', contiene: 'LARGO_MAXIMO_OTRO' } }],
  },
  'components/docente/armar-diagnostico.tsx|80': {
    cliente: 80,
    servidores: [{ campo: 'título propio del diagnóstico', valor: { archivo: 'app/api/teacher/diagnosticos/[id]/cuestionarios/route.ts', patron: /titulo: textoSeguro\(\{ max: (\d+) \}\)/ }, aplicadoEn: { archivo: 'app/api/teacher/diagnosticos/[id]/cuestionarios/route.ts', contiene: 'textoSeguro({ max: 80 })' } }],
  },
  'components/docente/banco-de-preguntas.tsx|100': { fuera: 'Filtro de búsqueda del banco: se manda por la URL de un GET y no se guarda.' },
  'components/docente/compartir-informe.tsx|LARGO_MAXIMO_PROXIMOS_PASOS': {
    cliente: constante('lib/informe-familia.ts', 'LARGO_MAXIMO_PROXIMOS_PASOS'),
    servidores: [{ campo: 'próximos pasos del informe', valor: constante('lib/informe-familia.ts', 'LARGO_MAXIMO_PROXIMOS_PASOS'), aplicadoEn: { archivo: 'lib/informe-familia.ts', contiene: '.slice(0, LARGO_MAXIMO_PROXIMOS_PASOS)' } }],
  },
  'components/docente/cortas-para-revisar.tsx|LARGO_NOTA': {
    cliente: constante('lib/cortas-revisadas.ts', 'LARGO_NOTA'),
    servidores: [{ campo: 'nota de una respuesta corta', valor: constante('lib/cortas-revisadas.ts', 'LARGO_NOTA'), aplicadoEn: { archivo: 'lib/cortas-revisadas.ts', contiene: 'limpiarTexto(x, LARGO_NOTA)' } }],
  },
  'components/docente/editar-guardada.tsx|2000': {
    cuenta: 3,
    cliente: 2000,
    servidores: [
      { campo: 'enunciado de la guardada', valor: constante('lib/banco-guardadas.ts', 'MAX_TEXTO'), aplicadoEn: { archivo: 'lib/banco-guardadas.ts', contiene: 'cambios.enunciado.length > MAX_TEXTO' } },
      { campo: 'explicación de la guardada', valor: constante('lib/banco-guardadas.ts', 'MAX_TEXTO'), aplicadoEn: { archivo: 'lib/banco-guardadas.ts', contiene: 'cambios.explicacion.length > MAX_TEXTO' } },
      { campo: 'respuestas aceptadas (todas juntas, una por línea)', valor: constante('lib/banco-guardadas.ts', 'MAX_TEXTO'), aplicadoEn: { archivo: 'app/api/teacher/banco/guardadas/[id]/route.ts', contiene: 'z.array(z.string().max(500)).max(5)' } },
    ],
  },
  'components/docente/editar-guardada.tsx|500': {
    cliente: 500,
    servidores: [{ campo: 'cada opción de la guardada', valor: { archivo: 'app/api/teacher/banco/guardadas/[id]/route.ts', patron: /opciones: z\.array\(z\.string\(\)\.max\((\d+)\)\)/ }, aplicadoEn: { archivo: 'lib/banco-guardadas.ts', contiene: 'x.length > 500 || tieneControles(x)' } }],
  },
  'components/docente/editar-guardada.tsx|30': { fuera: 'Un número (la respuesta numérica): el servidor lo recibe como número finito, no como texto.' },
  'components/docente/ficha-alumno.tsx|120': {
    cliente: 120,
    servidores: [{ campo: 'qué prepara el alumno (contexto)', valor: constante('lib/alumnos-docente-server.ts', 'LARGO_MAXIMO_CONTEXTO'), aplicadoEn: { archivo: 'app/api/teacher/alumnos/[userId]/route.ts', contiene: 'textoSeguro({ max: LARGO_MAXIMO_CONTEXTO })' } }],
  },
  'components/docente/ficha-pedagogica.tsx|LARGO.corto': {
    cliente: propiedad('lib/fichas.ts', 'LARGO', 'corto'),
    servidores: [{ campo: 'campos cortos de la ficha', valor: propiedad('lib/fichas.ts', 'LARGO', 'corto'), aplicadoEn: { archivo: 'lib/fichas.ts', contiene: 'texto(LARGO.corto)' } }],
  },
  'components/docente/ficha-pedagogica.tsx|LARGO.largo': {
    cuenta: 2,
    cliente: propiedad('lib/fichas.ts', 'LARGO', 'largo'),
    servidores: [
      { campo: 'cómo evalúa', valor: propiedad('lib/fichas.ts', 'LARGO', 'largo'), aplicadoEn: { archivo: 'lib/fichas.ts', contiene: 'comoEvalua: texto(LARGO.largo, true)' } },
      { campo: 'observaciones', valor: propiedad('lib/fichas.ts', 'LARGO', 'largo'), aplicadoEn: { archivo: 'lib/fichas.ts', contiene: 'observaciones: texto(LARGO.largo, true)' } },
    ],
  },
  'components/docente/ficha-pedagogica.tsx|LARGO.nombre': {
    cliente: propiedad('lib/fichas.ts', 'LARGO', 'nombre'),
    servidores: [{ campo: 'nombre en la ficha', valor: propiedad('lib/fichas.ts', 'LARGO', 'nombre'), aplicadoEn: { archivo: 'lib/fichas.ts', contiene: 'textoSeguro({ max: LARGO.nombre, obligatorio: true })' } }],
  },
  'components/docente/importar-de-moodle.tsx|120': {
    cliente: 120,
    servidores: [{ campo: 'título del cuestionario importado', valor: propiedad('lib/topes-docente.ts', 'TOPES_DOCENTE', 'titulo'), aplicadoEn: { archivo: 'app/api/teacher/quizzes/route.ts', contiene: 'mensajeDeCampo(tituloLeido.motivo, TOPES_DOCENTE.titulo)' } }],
  },
  'components/docente/revisar-cuestionario.tsx|120': {
    cliente: 120,
    servidores: [
      { campo: 'título del cuestionario (crear)', valor: propiedad('lib/topes-docente.ts', 'TOPES_DOCENTE', 'titulo'), aplicadoEn: { archivo: 'app/api/teacher/quizzes/route.ts', contiene: 'mensajeDeCampo(tituloLeido.motivo, TOPES_DOCENTE.titulo)' } },
    ],
  },
  'components/docente/separar-tema.tsx|200': {
    cliente: 200,
    servidores: [{ campo: 'cada pedazo de un tema', valor: { archivo: 'lib/separar-guardado.ts', patron: /p\.length > (\d+)\)\) return null/ }, aplicadoEn: { archivo: 'lib/separar-guardado.ts', contiene: 'tieneControles(String(p ?? \'\'), true)' } }],
  },
  'components/docente/grupo/crear-grupo.tsx|LARGO_MAXIMO_NOMBRE_DE_GRUPO': {
    cliente: constante('lib/classrooms.ts', 'LARGO_MAXIMO_NOMBRE_DE_GRUPO'),
    servidores: [{ campo: 'nombre del grupo', valor: constante('lib/classrooms.ts', 'LARGO_MAXIMO_NOMBRE_DE_GRUPO'), aplicadoEn: { archivo: 'app/api/teacher/classrooms/route.ts', contiene: 'name.length > LARGO_MAXIMO_NOMBRE_DE_GRUPO' } }],
  },
  'components/temario/paso-materia.tsx|TOPES_DOCENTE.nombreDeMateria': {
    cliente: propiedad('lib/topes-docente.ts', 'TOPES_DOCENTE', 'nombreDeMateria'),
    servidores: [{ campo: 'nombre de la materia', valor: propiedad('lib/topes-docente.ts', 'TOPES_DOCENTE', 'nombreDeMateria'), aplicadoEn: { archivo: 'lib/topes-docente.ts', contiene: 'TOPES_DOCENTE.nombreDeMateria' } }],
  },
  'components/docente/correcciones.tsx|LARGO_MAXIMO_DEVOLUCION': {
    cuenta: 2,
    cliente: constante('lib/ensayo.ts', 'LARGO_MAXIMO_DEVOLUCION'),
    servidores: [
      { campo: 'devolución de un criterio', valor: constante('lib/ensayo.ts', 'LARGO_MAXIMO_DEVOLUCION'), aplicadoEn: { archivo: 'lib/ensayo.ts', contiene: 'v.trim().length > LARGO_MAXIMO_DEVOLUCION' } },
      { campo: 'devolución general', valor: constante('lib/ensayo.ts', 'LARGO_MAXIMO_DEVOLUCION'), aplicadoEn: { archivo: 'app/api/teacher/correcciones/[answerId]/confirmar/route.ts', contiene: 'excedeLaDevolucion(cuerpo)' } },
    ],
  },
  // ─── Alumno ────────────────────────────────────────────────────────────────
  // EQE2.2: el nombre de la cuenta.
  'components/cuenta/datos-de-la-cuenta.tsx|80': {
    cliente: 80,
    servidores: [{ campo: 'nombre de la cuenta', valor: constante('lib/nombre-de-cuenta.ts', 'NOMBRE_MAXIMO'), aplicadoEn: { archivo: 'app/api/user/profile/route.ts', contiene: 'leerNombreDeCuenta' } }],
  },
  'components/entrada/link-de-grupo.tsx|80': {
    cliente: 80,
    servidores: [{ campo: 'nombre del invitado al entrar a un grupo', valor: { archivo: 'app/api/classrooms/join/route.ts', patron: /nombreDePersonaLimpio\(body\?\.displayName, (\d+)\)/ }, aplicadoEn: { archivo: 'app/api/classrooms/join/route.ts', contiene: 'nombreDePersonaLimpio(body?.displayName, 80)' } }],
  },
  'components/portal/entrar-al-portal.tsx|80': {
    cliente: 80,
    servidores: [{ campo: 'nombre del invitado al entrar al portal de un instituto', valor: constante('lib/portal-entrada-server.ts', 'LARGO_MAXIMO_DEL_NOMBRE_DE_ENTRADA'), aplicadoEn: { archivo: 'app/api/i/[slug]/entrar/route.ts', contiene: 'LARGO_MAXIMO_DEL_NOMBRE_DE_ENTRADA' } }],
  },
  // BW1b · Pedir una materia (portal): el nombre del invitado, el de la materia y el email opcional.
  'components/portal/pedir-materia.tsx|80': {
    cliente: 80,
    servidores: [{ campo: 'nombre del invitado al pedir una materia', valor: constante('lib/portal-entrada-server.ts', 'LARGO_MAXIMO_DEL_NOMBRE_DE_ENTRADA'), aplicadoEn: { archivo: 'app/api/i/[slug]/entrar/route.ts', contiene: 'LARGO_MAXIMO_DEL_NOMBRE_DE_ENTRADA' } }],
  },
  'components/portal/pedir-materia.tsx|120': {
    cliente: 120,
    servidores: [{ campo: 'nombre de la materia pedida', valor: constante('lib/pedido-de-materia.ts', 'LARGO_MAXIMO_DEL_NOMBRE_DE_MATERIA'), aplicadoEn: { archivo: 'lib/pedido-de-materia.ts', contiene: 'LARGO_MAXIMO_DEL_NOMBRE_DE_MATERIA)' } }],
  },
  'components/portal/pedir-materia.tsx|254': {
    cliente: 254,
    servidores: [{ campo: 'email opcional del pedido de materia', valor: constante('lib/pedido-de-materia.ts', 'LARGO_MAXIMO_DEL_EMAIL'), aplicadoEn: { archivo: 'lib/pedido-de-materia.ts', contiene: 'LARGO_MAXIMO_DEL_EMAIL' } }],
  },
  'components/alumno/mis-aulas.tsx|12': { fuera: 'Código del grupo: el servidor lo normaliza y exige 6 caracteres (isValidJoinCode); no se guarda como texto libre.' },
  'components/quiz-answer-inputs/essay-input.tsx|LARGO_MAXIMO_RESPUESTA': {
    cliente: constante('lib/ensayo.ts', 'LARGO_MAXIMO_RESPUESTA'),
    servidores: [{ campo: 'respuesta de un ensayo', valor: constante('lib/ensayo.ts', 'LARGO_MAXIMO_RESPUESTA'), aplicadoEn: { archivo: 'lib/ensayo.ts', contiene: '.slice(0, LARGO_MAXIMO_RESPUESTA)' } }],
  },
  // ─── Fuera de teacher/student, ya con su tope ──────────────────────────────
  'components/feedback-button.tsx|4000': {
    cliente: 4000,
    servidores: [{ campo: 'descripción del reporte', valor: constante('app/api/feedback/route.ts', 'MAX_DESCRIPTION'), aplicadoEn: { archivo: 'app/api/feedback/route.ts', contiene: 'MAX_DESCRIPTION' } }],
  },
  'components/ayuda/como-hago.tsx|MAX': {
    cliente: constante('components/ayuda/como-hago.tsx', 'MAX'),
    servidores: [{ campo: 'pregunta de «Cómo hago»', valor: constante('lib/como-hago-ia.ts', 'MAX_PREGUNTA'), aplicadoEn: { archivo: 'app/api/ayuda/como-hago/route.ts', contiene: 'pregunta.length > MAX_PREGUNTA' } }],
  },
  'components/caparazon/buscador-de-la-barra.tsx|MAX_PREGUNTA': {
    cliente: constante('components/caparazon/buscador-de-la-barra.tsx', 'MAX_PREGUNTA'),
    servidores: [{ campo: 'pregunta del buscador de la barra', valor: constante('lib/como-hago-ia.ts', 'MAX_PREGUNTA'), aplicadoEn: { archivo: 'app/api/ayuda/como-hago/route.ts', contiene: 'pregunta.length > MAX_PREGUNTA' } }],
  },
  'components/autodidacta/encuesta.tsx|COMENTARIO_MAX': {
    cliente: constante('lib/opiniones.ts', 'COMENTARIO_MAX'),
    servidores: [{ campo: 'comentario de la encuesta', valor: constante('lib/opiniones.ts', 'COMENTARIO_MAX'), aplicadoEn: { archivo: 'lib/opiniones.ts', contiene: 'limpio.length > COMENTARIO_MAX' } }],
  },
  'components/autodidacta/cambiar-nombre.tsx|120': {
    cliente: 120,
    servidores: [{ campo: 'nombre de la materia personal', valor: { archivo: 'lib/autodidacta-server.ts', patron: /limpio\.length <= (\d+) \? limpio/ }, aplicadoEn: { archivo: 'lib/autodidacta-server.ts', contiene: 'nombreDeMateriaValido' } }],
  },
  'app/(app)/autodidacta/autodidacta-cliente.tsx|120': { fuera: 'Nombre de la materia personal al crearla desde el programa: lo valida `nombreDeMateriaValido` (la misma que cambiar-nombre).' },
  'app/(app)/autodidacta/autodidacta-cliente.tsx|LARGO_MAXIMO_DE_TEMAS_ESCRITOS': { fuera: 'CN1: los temas escritos se leen en el navegador (sin IA ni red) y se topan ahí a 30 unidades, 200 temas y 120 caracteres; la ruta de materias los vuelve a topar (más holgado, 500 temas y 300 caracteres, porque también recibe lo que lee un archivo).' },
  'components/autodidacta/sumar-temas.tsx|LARGO_MAXIMO_DE_TEMAS_ESCRITOS': { fuera: 'CO1: los temas escritos se leen en el navegador (la lectura de CN1) y llegan al servidor ya partidos: la ruta los topa a 500 temas en total, 30 unidades y 300 caracteres por nombre, los de la creación.' },
  'components/autodidacta/sumar-temas.tsx|TOPES_PARA_SUMAR.nombre': { fuera: 'CO1: nombre de la unidad nueva; la ruta (pedidoParaSumar) y `sumarTemas` lo topan con el mismo TOPES_PARA_SUMAR.nombre (300), el de la creación.' },
  'components/entrada/ingreso-con-email.tsx|7': { fuera: 'Código de ingreso por mail: se valida a otra medida en la entrada, no es un texto que se guarde.' },
  'components/pagos/resumen-de-pago.tsx|40': { fuera: 'Código promocional: se busca en la tabla de códigos, no se guarda lo escrito.' },
  // ─── Admin ─────────────────────────────────────────────────────────────────
  'components/admin/acreditar-plan.tsx|300': { fuera: ADMIN },
  'components/admin/banco-del-programa.tsx|MAXIMO_DEL_DETALLE_DE_RETIRO': {
    cliente: constante('lib/programas-compartidos-banco.ts', 'MAXIMO_DEL_DETALLE_DE_RETIRO'),
    servidores: [{ campo: 'motivo «otro» del retiro', valor: constante('lib/programas-compartidos-banco.ts', 'MAXIMO_DEL_DETALLE_DE_RETIRO'), aplicadoEn: { archivo: 'lib/programas-compartidos-banco.ts', contiene: 'texto.length <= MAXIMO_DEL_DETALLE_DE_RETIRO' } }],
  },
  'components/admin/buzon-de-reportes.tsx|1000': { fuera: ADMIN },
  'components/admin/instituciones/calendario-del-instituto.tsx|NOMBRE_MAXIMO_DEL_TURNO': { fuera: ADMIN + ' COM4b: el calendario lo valida calendarioValido (nombre de 2 a 60), que usa la ruta PATCH.' },
  'components/admin/codigos.tsx|40': { fuera: ADMIN },
  'components/admin/codigos.tsx|300': { fuera: ADMIN },
  'components/admin/compartir-programa.tsx|40': { fuera: ADMIN },
  'components/admin/editor-de-programa.tsx|TOPE_NOMBRE': { cuenta: 2, fuera: ADMIN },
  'components/admin/editor-de-programa.tsx|TOPE_NOMBRE_MATERIA': { cuenta: 2, fuera: ADMIN },
  'components/admin/gasto-anuncios.tsx|CAMPANA_MAX': { fuera: ADMIN },
  'components/admin/instituciones/editor-de-institucion.tsx|120': { cuenta: 2, fuera: ADMIN },
  'components/admin/instituciones/editor-de-institucion.tsx|40': { fuera: ADMIN },
  'components/admin/instituciones/editor-de-institucion.tsx|600': { fuera: ADMIN },
  'components/admin/instituciones/nueva-institucion.tsx|120': { fuera: ADMIN },
  'components/admin/instituciones/nueva-institucion.tsx|40': { fuera: ADMIN },
  'components/admin/links-por-canal.tsx|40': { fuera: ADMIN },
}

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    if (n === 'node_modules' || n.startsWith('.')) return []
    if (statSync(p).isDirectory()) return archivos(p)
    return /\.tsx$/.test(n) && !/\.test\.tsx$/.test(n) ? [p] : []
  })
}

/** Cada `maxLength={...}` (o `maxLength="..."`) de las pantallas, con su archivo. */
export function maxLengths(fuente: string): string[] {
  return [...fuente.matchAll(/\bmaxLength=(?:\{([^}]+)\}|"(\d+)")/g)].map((m) => (m[1] ?? m[2]).trim())
}

const valorDe = ({ archivo, patron }: Valor): number | null => {
  const m = patron.exec(leerFuente(join(RAIZ, archivo)).replace(/\r\n/g, '\n'))
  return m ? Number(m[1].replace(/_/g, '')) : null
}

describe('maxLengths', () => {
  it('lee el de llaves y el de comillas, y nada más', () => {
    expect(maxLengths('<input maxLength={80} /><input maxLength={LARGO.corto} /><textarea maxLength="12" />')).toEqual(['80', 'LARGO.corto', '12'])
    expect(maxLengths('<input minLength={2} />')).toEqual([])
  })
})

/** El texto que el usuario escribe y la pantalla corta con `.slice` antes de guardarlo, sin avisar. */
export function recortesAlEscribir(fuente: string): number {
  return [...fuente.matchAll(/target\.value\)?\.slice\(/g)].length
}

/** LS413 · Los `max={…}` de cada `<ContadorDeCaracteres>`. */
export function maximosDeContadores(fuente: string): string[] {
  return [...fuente.matchAll(/<ContadorDeCaracteres\b[^>]*?\bmax=\{([^}]+)\}/g)].map((m) => m[1].trim())
}

describe('recortesAlEscribir / maximosDeContadores', () => {
  it('cuentan lo que dicen', () => {
    expect(recortesAlEscribir('onChange={(e) => f(e.target.value.slice(0, 5))} g(normalizar(ev.target.value).slice(0, 6))')).toBe(2)
    expect(recortesAlEscribir('onChange={(e) => f(e.target.value)}')).toBe(0)
    expect(maximosDeContadores('<ContadorDeCaracteres largo={a.length} max={LARGO.largo} />')).toEqual(['LARGO.largo'])
  })
})

/** Dónde se corta lo que se escribe a propósito, sin contador (con su motivo). Esta lista sólo se achica. */
const RECORTES_SIN_CONTADOR: Record<string, string> = {
  'components/entrada/bienvenida.tsx': 'Código del grupo: se normaliza a 6 caracteres mientras se escribe; no es texto libre.',
  'components/entrada/campo-codigo.tsx': 'Código del grupo: se normaliza a 6 caracteres mientras se escribe; no es texto libre.',
}

describe('LS413 · lo que la pantalla corta mientras se escribe se ve', () => {
  const sinAviso: string[] = []
  const contadoresSinCampo: string[] = []
  for (const dir of ['components', 'app']) {
    for (const abs of archivos(join(RAIZ, dir))) {
      const rel = abs.slice(RAIZ.length + 1).replace(/\\/g, '/')
      const fuente = leerFuente(abs)
      if (recortesAlEscribir(fuente) > 0 && maximosDeContadores(fuente).length === 0 && !(rel in RECORTES_SIN_CONTADOR)) sinAviso.push(rel)
      const tope = new Set(maxLengths(fuente))
      for (const max of maximosDeContadores(fuente)) if (!tope.has(max)) contadoresSinCampo.push(`${rel}: max={${max}}`)
    }
  }
  it('un `.slice` sobre lo que se escribe lleva un contador al lado', () => expect(sinAviso).toEqual([]))
  it('el max de cada contador es el maxLength de un campo del mismo archivo', () => expect(contadoresSinCampo).toEqual([]))
  it('las excepciones siguen existiendo', () => {
    for (const rel of Object.keys(RECORTES_SIN_CONTADOR)) expect(recortesAlEscribir(leerFuente(join(RAIZ, rel))), rel).toBeGreaterThan(0)
  })
})

describe('LS404 · cada maxLength de una pantalla tiene su tope en el servidor', () => {
  const encontrados = new Map<string, number>()
  for (const dir of ['components', 'app']) {
    for (const abs of archivos(join(RAIZ, dir))) {
      const rel = abs.slice(RAIZ.length + 1).replace(/\\/g, '/')
      for (const expresion of maxLengths(leerFuente(abs))) {
        const clave = `${rel}|${expresion}`
        encontrados.set(clave, (encontrados.get(clave) ?? 0) + 1)
      }
    }
  }

  it('no hay un maxLength que falte en la tabla ni una fila que ya no exista', () => {
    const sinFila = [...encontrados.keys()].filter((c) => !(c in TABLA))
    const sinPantalla = Object.keys(TABLA).filter((c) => !encontrados.has(c))
    expect({ sinFila, sinPantalla }).toEqual({ sinFila: [], sinPantalla: [] })
  })

  it('cada fila aparece tantas veces como dice', () => {
    const mal = Object.entries(TABLA)
      .filter(([clave, fila]) => encontrados.has(clave) && (fila.cuenta ?? 1) !== encontrados.get(clave))
      .map(([clave, fila]) => `${clave}: la tabla dice ${fila.cuenta ?? 1}, hay ${encontrados.get(clave)}`)
    expect(mal).toEqual([])
  })

  for (const [clave, fila] of Object.entries(TABLA)) {
    if ('fuera' in fila) {
      it(`${clave}: queda fuera con su motivo`, () => expect(fila.fuera.length).toBeGreaterThan(15))
      continue
    }
    it(`${clave}: el tope de la pantalla es el del servidor y la ruta lo aplica`, () => {
      const [archivo, expresion] = clave.split('|')
      const delCliente =
        typeof fila.cliente === 'number' ? fila.cliente : fila.cliente ? valorDe(fila.cliente) : null
      expect(delCliente, `no se pudo leer el valor de la pantalla de ${clave}`).not.toBeNull()
      if (/^\d+$/.test(expresion)) expect(delCliente).toBe(Number(expresion))
      expect(fila.servidores.length).toBe(fila.cuenta ?? 1)
      void archivo
      for (const s of fila.servidores) {
        expect(valorDe(s.valor), `${s.campo}: no se pudo leer el tope del servidor`).toBe(delCliente)
        const fuente = leerFuente(join(RAIZ, s.aplicadoEn.archivo)).replace(/\r\n/g, '\n')
        expect(fuente, `${s.campo}: ${s.aplicadoEn.archivo} ya no menciona «${s.aplicadoEn.contiene}»`).toContain(s.aplicadoEn.contiene)
      }
    })
  }
})
