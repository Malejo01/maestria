import { describe, expect, it } from 'vitest'
import { resolve } from 'node:path'
import { carpetaPedida, raizTurbopack } from './raiz-turbopack.mjs'

const principal = resolve('/repos/maestria')
const worktree = resolve(principal, '.claude/worktrees/x')
const conBarras = principal.replace(/\\/g, '/')

describe('carpetaPedida', () => {
  it('sin argumentos es la carpeta actual', () => {
    expect(carpetaPedida([], worktree)).toBe(worktree)
  })

  it('toma el argumento posicional, relativo o absoluto', () => {
    expect(carpetaPedida(['.claude/worktrees/x'], principal)).toBe(worktree)
    expect(carpetaPedida([worktree, '-p', '3001'], principal)).toBe(worktree)
  })

  it('no confunde el valor de una opción con la carpeta', () => {
    expect(carpetaPedida(['-p', '3001'], principal)).toBe(principal)
    expect(carpetaPedida(['--hostname', '0.0.0.0', '.claude/worktrees/x'], principal)).toBe(worktree)
    expect(carpetaPedida(['--port=3001', '--turbopack'], principal)).toBe(principal)
  })
})

describe('raizTurbopack', () => {
  it('con un worktree es la carpeta principal, con barras /', () => {
    expect(raizTurbopack({ carpeta: worktree, principal })).toBe(conBarras)
  })

  it('en la carpeta principal no define nada', () => {
    expect(raizTurbopack({ carpeta: principal, principal })).toBeNull()
    expect(raizTurbopack({ carpeta: `${principal}/`, principal })).toBeNull()
  })

  it('respeta la que ya definió el usuario', () => {
    expect(raizTurbopack({ carpeta: worktree, principal, yaDefinida: 'D:/otra' })).toBeNull()
  })

  it('una variable vacía cuenta como no definida', () => {
    expect(raizTurbopack({ carpeta: worktree, principal, yaDefinida: '' })).toBe(conBarras)
  })

  it('si no se sabe cuál es la principal, no define nada', () => {
    expect(raizTurbopack({ carpeta: worktree, principal: null })).toBeNull()
  })

  it.runIf(process.platform === 'win32')('en Windows no distingue mayúsculas', () => {
    expect(raizTurbopack({ carpeta: principal.toUpperCase(), principal })).toBeNull()
  })
})
