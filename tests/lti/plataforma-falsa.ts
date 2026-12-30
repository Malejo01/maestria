/**
 * L68-4 · Un Moodle de mentira para probar LTI 1.3 sin Docker (ADR M3 §4 y §8).
 *
 * Firma sus `id_token` con `RS256` (`node:crypto`), publica su JWKS y arma un launch válido y un caso malo por cada regla. Cada
 * caso cambia **una sola cosa** respecto del válido: así, cuando exista `lib/lti/validar.ts` (L64-5), un rechazo dice qué regla
 * lo frenó. Todo es ficticio: dominios `.invalid`, personas inventadas, claves generadas al correr.
 */
import { createHmac, createPublicKey, generateKeyPairSync, sign, verify, type KeyObject } from 'node:crypto'

const L = 'https://purl.imsglobal.org/spec/lti/claim/'
export const CLAIM = {
  tipo: `${L}message_type`,
  version: `${L}version`,
  despliegue: `${L}deployment_id`,
  destino: `${L}target_link_uri`,
  recurso: `${L}resource_link`,
  curso: `${L}context`,
  roles: `${L}roles`,
  custom: `${L}custom`,
  lis: `${L}lis`,
  notas: 'https://purl.imsglobal.org/spec/lti-ags/claim/endpoint',
  elegir: 'https://purl.imsglobal.org/spec/lti-dl/claim/deep_linking_settings',
} as const

export const ROL = {
  docente: 'http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor',
  alumno: 'http://purl.imsglobal.org/vocab/lis/v2/membership#Learner',
} as const

export const ORIGEN = 'https://maestria.invalid'
export const AHORA = new Date('2027-01-20T15:00:00Z')

export type Claims = Record<string, unknown>
export interface Jwk { kty?: string; n?: string; e?: string; kid: string; alg: string; use: string }

export const aBase64Url = (algo: unknown) => Buffer.from(JSON.stringify(algo)).toString('base64url')

export function abrir(token: string): { cabecera: Claims; claims: Claims; firmado: string; firma: Buffer } {
  const [c, p, f] = token.split('.')
  const leer = (parte: string) => JSON.parse(Buffer.from(parte, 'base64url').toString('utf8')) as Claims
  return { cabecera: leer(c), claims: leer(p), firmado: `${c}.${p}`, firma: Buffer.from(f ?? '', 'base64url') }
}

/** La firma `RS256` contra la clave del `kid` del token, buscada en ese JWKS. */
export function firmaValida(token: string, jwks: { keys: Jwk[] }): boolean {
  const { cabecera, firmado, firma } = abrir(token)
  if (cabecera.alg !== 'RS256') return false
  const jwk = jwks.keys.find((k) => k.kid === cabecera.kid)
  if (!jwk) return false
  return verify('RSA-SHA256', Buffer.from(firmado), createPublicKey({ key: { ...jwk }, format: 'jwk' }), firma)
}

function parDeClaves(kid: string) {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const jwk: Jwk = { ...(publicKey.export({ format: 'jwk' }) as { kty: string; n: string; e: string }), kid, alg: 'RS256', use: 'sig' }
  return { jwk, privada: privateKey }
}

export function firmar(claims: Claims, privada: KeyObject, cabecera: Claims): string {
  const firmado = `${aBase64Url(cabecera)}.${aBase64Url(claims)}`
  return `${firmado}.${sign('RSA-SHA256', Buffer.from(firmado), privada).toString('base64url')}`
}

export function crearPlataformaFalsa() {
  const issuer = 'https://moodle.invalid'
  const clientId = 'maestria-ficticio'
  const deploymentId = '1'
  let serie = 1
  let actual = parDeClaves('clave-1')
  return {
    issuer,
    clientId,
    deploymentId,
    jwks: () => ({ keys: [actual.jwk] }),
    /** Rota la clave sin avisar, como hace un Moodle: `kid` nuevo en el JWKS y en los tokens que firme desde ahora. */
    rotar() {
      serie += 1
      actual = parDeClaves(`clave-${serie}`)
    },
    firmar: (claims: Claims, cabecera: Claims = {}) => firmar(claims, actual.privada, { typ: 'JWT', alg: 'RS256', kid: actual.jwk.kid, ...cabecera }),
  }
}

export type Plataforma = ReturnType<typeof crearPlataformaFalsa>

/**
 * Los claims de un launch como los manda Moodle. Trae a propósito datos que MaestrIA **no** guarda (email, foto, legajo, nombre
 * del curso): quien lea los claims tiene que descartarlos.
 */
export function claimsDelLaunch(p: Plataforma, opciones: { rol?: keyof typeof ROL; elegirTarea?: boolean; nonce?: string; ahora?: Date } = {}): Claims {
  const { rol = 'alumno', elegirTarea = false, nonce = 'nonce-ficticio-1', ahora = AHORA } = opciones
  const s = Math.floor(ahora.getTime() / 1000)
  return {
    iss: p.issuer,
    aud: p.clientId,
    sub: rol === 'docente' ? '7' : '42',
    iat: s,
    exp: s + 3600,
    nonce,
    name: rol === 'docente' ? 'Docente Ficticia' : 'Alumne Ficticie',
    email: 'no-se-guarda@ejemplo.invalid',
    picture: `${p.issuer}/foto-ficticia.png`,
    [CLAIM.tipo]: elegirTarea ? 'LtiDeepLinkingRequest' : 'LtiResourceLinkRequest',
    [CLAIM.version]: '1.3.0',
    [CLAIM.despliegue]: p.deploymentId,
    [CLAIM.destino]: `${ORIGEN}/api/lti/launch`,
    [CLAIM.curso]: { id: 'curso-10', title: 'Curso ficticio que no se guarda' },
    [CLAIM.roles]: [ROL[rol]],
    [CLAIM.lis]: { person_sourcedid: 'legajo-que-no-se-guarda' },
    ...(elegirTarea
      ? { [CLAIM.elegir]: { deep_link_return_url: `${p.issuer}/mod/lti/contentitem_return.php`, accept_types: ['ltiResourceLink'], data: 'dato-opaco-de-moodle' } }
      : {
          [CLAIM.recurso]: { id: 'actividad-5' },
          [CLAIM.custom]: { maestria_recurso: 'recurso-ficticio-1' },
          [CLAIM.notas]: {
            scope: ['https://purl.imsglobal.org/spec/lti-ags/scope/score'],
            lineitem: `${p.issuer}/mod/lti/services.php/10/lineitems/5/lineitem`,
          },
        }),
  }
}

/** Todo lo que mira la validación de un launch: lo que llega, lo que había guardado y lo que está dado de alta. */
export interface Escenario {
  idToken: string
  /** El `state` del formulario, el de la cookie y lo que se guardó al empezar el ingreso. */
  state: string
  cookie: string | null
  guardado: { state: string; nonce: string; venceEl: Date; usadoEl: Date | null } | null
  registro: { issuer: string; clientId: string; despliegues: string[]; jwks: { keys: Jwk[] } }
  origen: string
  ahora: Date
}

export function launchValido(p: Plataforma, claims: Claims = claimsDelLaunch(p)): Escenario {
  const state = 'state-ficticio-1'
  return {
    idToken: p.firmar(claims),
    state,
    cookie: state,
    guardado: { state, nonce: String(claims.nonce), venceEl: new Date(AHORA.getTime() + 5 * 60_000), usadoEl: null },
    registro: { issuer: p.issuer, clientId: p.clientId, despliegues: [p.deploymentId], jwks: p.jwks() },
    origen: ORIGEN,
    ahora: AHORA,
  }
}

export interface CasoMalo {
  regla: string
  /** Lo único que cambia respecto del válido: `firma`, `cabecera.x`, `claims.x` o un campo del escenario. */
  cambia: string[]
  armar: (p: Plataforma) => Escenario
}

const SEGUNDOS = Math.floor(AHORA.getTime() / 1000)

/** El válido con otros claims, firmado de nuevo y con lo guardado igual que en el válido. */
const conClaims = (cambios: (p: Plataforma) => Claims) => (p: Plataforma): Escenario => {
  const escenario = launchValido(p)
  return { ...escenario, idToken: p.firmar({ ...claimsDelLaunch(p), ...cambios(p) }) }
}
const conEscenario = (cambios: (valido: Escenario) => Partial<Escenario>) => (p: Plataforma): Escenario => {
  const escenario = launchValido(p)
  return { ...escenario, ...cambios(escenario) }
}
const conToken = (cambiar: (token: string, p: Plataforma) => string) => (p: Plataforma): Escenario => {
  const escenario = launchValido(p)
  return { ...escenario, idToken: cambiar(escenario.idToken, p) }
}

/** Uno por regla del ADR M3 §4. */
export const CASOS_MALOS: CasoMalo[] = [
  {
    regla: 'firma: claims cambiados después de firmar',
    cambia: ['claims.sub', 'firma'],
    armar: conToken((token) => {
      const [cabecera, , firma] = token.split('.')
      return `${cabecera}.${aBase64Url({ ...abrir(token).claims, sub: '1' })}.${firma}`
    }),
  },
  {
    regla: 'firma: otra clave que dice ser la registrada',
    cambia: ['firma'],
    armar: conToken((token) => firmar(abrir(token).claims, parDeClaves('clave-1').privada, abrir(token).cabecera)),
  },
  {
    regla: 'firma: sin firma (`alg: none`)',
    cambia: ['cabecera.alg', 'firma'],
    armar: conToken((token) => `${aBase64Url({ ...abrir(token).cabecera, alg: 'none' })}.${token.split('.')[1]}.`),
  },
  {
    regla: 'firma: `HS256` usando la clave pública como secreto',
    cambia: ['cabecera.alg', 'firma'],
    armar: conToken((token, p) => {
      const firmado = `${aBase64Url({ ...abrir(token).cabecera, alg: 'HS256' })}.${token.split('.')[1]}`
      return `${firmado}.${createHmac('sha256', JSON.stringify(p.jwks().keys[0])).update(firmado).digest('base64url')}`
    }),
  },
  {
    regla: 'solo el JWKS dado de alta: la clave viene en el propio token (`jwk` y `jku`)',
    cambia: ['cabecera.jku', 'cabecera.jwk', 'firma'],
    armar: conToken((token) => {
      const ajena = parDeClaves('clave-1')
      return firmar(abrir(token).claims, ajena.privada, { ...abrir(token).cabecera, jwk: ajena.jwk, jku: 'https://atacante.invalid/jwks' })
    }),
  },
  { regla: '`kid` desconocido', cambia: ['cabecera.kid', 'firma'], armar: conToken((token, p) => p.firmar(abrir(token).claims, { kid: 'clave-que-no-esta' })) },
  { regla: '`iss` exacto', cambia: ['claims.iss'], armar: conClaims((p) => ({ iss: `${p.issuer}/` })) },
  { regla: '`aud` sin nuestro `client_id`', cambia: ['claims.aud'], armar: conClaims(() => ({ aud: 'otra-herramienta' })) },
  { regla: 'varios `aud` y sin `azp`', cambia: ['claims.aud'], armar: conClaims((p) => ({ aud: [p.clientId, 'otra-herramienta'] })) },
  { regla: '`azp` de otra herramienta', cambia: ['claims.aud', 'claims.azp'], armar: conClaims((p) => ({ aud: [p.clientId, 'otra-herramienta'], azp: 'otra-herramienta' })) },
  { regla: 'vencido (`exp`, con 60 s de tolerancia)', cambia: ['claims.exp'], armar: conClaims(() => ({ exp: SEGUNDOS - 61 })) },
  { regla: '`iat` de más de 5 minutos', cambia: ['claims.iat'], armar: conClaims(() => ({ iat: SEGUNDOS - 361 })) },
  { regla: '`iat` en el futuro', cambia: ['claims.iat'], armar: conClaims(() => ({ iat: SEGUNDOS + 61 })) },
  { regla: '`deployment_id` sin registrar', cambia: [`claims.${CLAIM.despliegue}`], armar: conClaims(() => ({ [CLAIM.despliegue]: '99' })) },
  { regla: 'versión distinta de `1.3.0`', cambia: [`claims.${CLAIM.version}`], armar: conClaims(() => ({ [CLAIM.version]: '1.1' })) },
  { regla: '`message_type` que no se espera', cambia: [`claims.${CLAIM.tipo}`], armar: conClaims(() => ({ [CLAIM.tipo]: 'LtiSubmissionReviewRequest' })) },
  { regla: '`target_link_uri` de otro origen', cambia: [`claims.${CLAIM.destino}`], armar: conClaims(() => ({ [CLAIM.destino]: `${ORIGEN}.atacante.invalid/api/lti/launch` })) },
  { regla: '`state` que no es el de la cookie', cambia: ['cookie'], armar: conEscenario(() => ({ cookie: 'state-de-otro-navegador' })) },
  { regla: 'sin la cookie del `state`', cambia: ['cookie'], armar: conEscenario(() => ({ cookie: null })) },
  { regla: '`state` que no está en la base', cambia: ['guardado'], armar: conEscenario(() => ({ guardado: null })) },
  { regla: '`state` vencido (5 minutos)', cambia: ['guardado'], armar: conEscenario((v) => ({ guardado: { ...v.guardado!, venceEl: new Date(AHORA.getTime() - 1000) } })) },
  { regla: '`nonce` ya gastado', cambia: ['guardado'], armar: conEscenario((v) => ({ guardado: { ...v.guardado!, usadoEl: new Date(AHORA.getTime() - 1000) } })) },
  { regla: '`nonce` que no es el de este ingreso', cambia: ['claims.nonce'], armar: conClaims(() => ({ nonce: 'nonce-de-otro-ingreso' })) },
]
