/**
 * Tanda AM · AM10: vista previa de los 5 mails al docente.
 *
 * Uso:
 *   npx tsx scripts/qa/mails-vista-previa.ts                       (--simulado, por defecto)
 *   npx tsx scripts/qa/mails-vista-previa.ts --salida=<carpeta>    (dónde escribir los HTML)
 *   npx tsx scripts/qa/mails-vista-previa.ts --enviar --env=staging
 *
 * Simulado: arma los 5 mails con datos ficticios y los escribe como HTML (y
 * texto plano) en el directorio temporal. No toca red, base ni variables.
 *
 * --enviar --env=staging: los manda por la API de Resend directo, SOLO a las
 * direcciones de ADMIN_EMAILS (leídas de .env.local, sin imprimirlas) o a
 * delivered@resend.dev. No usa la base ni `mails_enviados`, no pasa por la
 * puerta `enviarMailAlDocente` y no toca MAESTRIA_MAILS_ACTIVOS. Se niega a
 * mandar a cualquier otra dirección y a correr contra otro entorno que staging.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import * as dotenv from 'dotenv'
import { armarMail, type DatosDeMail, type Plantilla } from '../../lib/email/plantillas'

export const DESTINO_DE_PRUEBA = 'delivered@resend.dev'
const SITIO = 'https://ejemplo.maestria.test'

/** Los 5 mails, con datos ficticios. */
export const MAILS_DE_VISTA_PREVIA: Array<{ archivo: string; datos: DatosDeMail }> = [
  { archivo: '1-bienvenida-1', datos: { tipo: 'bienvenida_1', nombre: 'Ana', urlDelBoton: `${SITIO}/teacher` } },
  { archivo: '2-bienvenida-2', datos: { tipo: 'bienvenida_2', nombre: 'Ana', urlDelBoton: `${SITIO}/teacher`, whatsapp: '+54 9 11 5555 0000' } },
  {
    archivo: '3-bienvenida-3',
    datos: {
      tipo: 'bienvenida_3',
      nombre: 'Ana',
      urlDelBoton: 'https://wa.me/?text=Hola',
      mensajeParaAlumnos: 'Hola, les dejo la tarea de funciones. Entren acá: https://ejemplo.maestria.test/aula/ABC123',
    },
  },
  {
    archivo: '4-tu-alumno-respondio',
    datos: { tipo: 'practico', nombre: 'Ana', urlDelBoton: `${SITIO}/teacher`, alumno: 'Juan', tema: 'funciones lineales', aciertos: 7, total: 10, leCuesta: 'la pendiente', otros: 2 },
  },
  {
    archivo: '5-semanal',
    datos: {
      tipo: 'semanal',
      nombre: 'Ana',
      urlDelBoton: `${SITIO}/teacher`,
      hayActividad: true,
      practicaron: 3,
      alumnos: 8,
      resumen: 'Esta semana practicaron 3 de tus 8 alumnos.\nJuan: 7 de 10.\nLucía: 9 de 10.',
    },
  },
]

export function armarTodos(): Array<{ archivo: string; mail: Plantilla }> {
  return MAILS_DE_VISTA_PREVIA.map(({ archivo, datos }) => ({
    archivo,
    mail: armarMail(datos, { urlDeBaja: `${SITIO}/avisos-mail/baja?t=ejemplo` }),
  }))
}

/** Las direcciones permitidas: ADMIN_EMAILS (en minúsculas) y la de pruebas de Resend. */
export function destinosPermitidos(adminEmails: string | undefined): string[] {
  const admin = (adminEmails ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes('@'))
  return [...new Set([...admin, DESTINO_DE_PRUEBA])]
}

/** Lanza si alguna dirección no está permitida (no imprime la dirección). */
export function exigirDestinosPermitidos(destinos: string[], permitidos: string[]): void {
  for (const d of destinos) {
    if (!permitidos.includes(d.trim().toLowerCase())) {
      throw new Error('Una dirección no está en ADMIN_EMAILS ni es delivered@resend.dev: no se manda.')
    }
  }
}

function valor(argv: string[], nombre: string): string | undefined {
  return argv.find((a) => a.startsWith(`--${nombre}=`))?.slice(nombre.length + 3)
}

function leerEnv(archivo: string): Record<string, string> {
  // MAESTRIA_RAIZ_ENV: la carpeta con los .env (un worktree no los tiene).
  const ruta = resolve(process.env.MAESTRIA_RAIZ_ENV || process.cwd(), archivo)
  return existsSync(ruta) ? dotenv.parse(readFileSync(ruta)) : {}
}

async function simulado(salida: string) {
  mkdirSync(salida, { recursive: true })
  for (const { archivo, mail } of armarTodos()) {
    writeFileSync(join(salida, `${archivo}.html`), mail.html, 'utf8')
    writeFileSync(join(salida, `${archivo}.txt`), `Asunto: ${mail.asunto}\nBotón: ${mail.boton.texto}\n\n${mail.texto}\n`, 'utf8')
    console.log(`${archivo}: «${mail.asunto}» · botón «${mail.boton.texto}»`)
  }
  console.log(`Escritos en ${salida}`)
}

async function enviar(argv: string[]) {
  if (valor(argv, 'env') !== 'staging') {
    throw new Error('--enviar solo corre con --env=staging.')
  }
  const staging = leerEnv('.env.staging.local')
  const local = leerEnv('.env.local')
  const clave = staging.AUTH_RESEND_KEY || local.AUTH_RESEND_KEY
  const desde = staging.AUTH_EMAIL_FROM || local.AUTH_EMAIL_FROM
  if (!clave || !desde) throw new Error('Falta AUTH_RESEND_KEY o AUTH_EMAIL_FROM en .env.staging.local / .env.local.')
  const permitidos = destinosPermitidos(local.ADMIN_EMAILS ?? staging.ADMIN_EMAILS)
  // Los destinos reales se arman aparte y se chequean contra la lista permitida: si alguien cambia
  // el `to`, la guardia lo frena. (La clave de Resend cae a .env.local porque staging no tiene
  // una propia; es la misma cuenta, y los destinos siguen siendo solo los permitidos.)
  const destinos = [...permitidos]
  exigirDestinosPermitidos(destinos, permitidos)

  for (const { archivo, mail } of armarTodos()) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: desde, to: destinos, subject: `[Vista previa] ${mail.asunto}`, text: mail.texto, html: mail.html }),
    })
    console.log(`${archivo}: ${res.ok ? 'enviado' : `error ${res.status}`} (a ${destinos.length} dirección/es permitida/s)`)
    if (!res.ok) process.exitCode = 1
  }
}

/** Con `argv` para probarlo en el mismo proceso (LS42: antes el test lanzaba `npx tsx`, 4 a 12 s cada vez). */
export async function main(argv: string[] = process.argv.slice(2)) {
  if (argv.includes('--enviar')) return enviar(argv)
  return simulado(valor(argv, 'salida') ?? join(tmpdir(), 'maestria-mails-vista-previa'))
}

// Solo corre como script, no al importarlo desde un test.
if (process.argv[1] && /mails-vista-previa\.ts$/.test(process.argv[1].replace(/\\/g, '/'))) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : 'Falló la vista previa.')
    process.exit(1)
  })
}
