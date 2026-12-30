/** `withSentryConfig` desde '@sentry/nextjs' está deprecado: va desde '@sentry/nextjs/config'. */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

describe('next.config.mjs', () => {
  it('importa withSentryConfig desde la entrada de configuración', () => {
    const config = readFileSync('next.config.mjs', 'utf8')
    expect(config).toContain("import { withSentryConfig } from '@sentry/nextjs/config'")
    expect(config).not.toContain("from '@sentry/nextjs'\n")
  })

  it('la versión instalada la exporta', () => {
    expect(typeof createRequire(import.meta.url)('@sentry/nextjs/config').withSentryConfig).toBe('function')
  })
})
