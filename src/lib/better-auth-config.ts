import { inject, InjectionToken, REQUEST } from '@angular/core'
import { createAuthClient, type BetterAuthClientOptions } from 'better-auth/client'

export const BETTER_AUTH_CONFIG_TOKEN = new InjectionToken<BetterAuthClientOptions>('BETTER_AUTH_CONFIG')

export const BETTER_AUTH_ENDPOINT = new InjectionToken<string>('BETTER_AUTH_ENDPOINT', {
  providedIn: 'root',
  factory: () => resolveEndpoint(inject(BETTER_AUTH_CONFIG_TOKEN)),
})

export const BETTER_AUTH_CLIENT = new InjectionToken('BETTER_AUTH_CLIENT', {
  providedIn: 'root',
  factory: () => createConfiguredAuthClient(inject(BETTER_AUTH_CONFIG_TOKEN)),
})

export function resolveConfig(options: BetterAuthClientOptions): BetterAuthClientOptions {
  const { baseURL } = options
  if (baseURL && /^https?:\/\//i.test(baseURL)) {
    return { ...options }
  }

  const request = inject(REQUEST, { optional: true })
  if (request) {
    return { ...options, baseURL: new URL(request.url).origin }
  }

  const origin = typeof window === 'undefined' ? undefined : window.location.origin
  return { ...options, baseURL: origin }
}

function resolveEndpoint(options: BetterAuthClientOptions): string {
  if (options.fetchOptions?.baseURL !== undefined) {
    return options.fetchOptions.baseURL
  }

  const path = (options.basePath ?? '/api/auth').replace(/^\/+|\/+$/g, '')
  const basePath = path ? `/${path}` : ''
  if (!options.baseURL) {
    return basePath
  }

  const base = new URL(options.baseURL)
  return `${base.origin}${base.pathname.replace(/\/+$/, '') || basePath}`
}

export function createConfiguredAuthClient<Options extends BetterAuthClientOptions>(options: Options) {
  return createAuthClient<Options>({
    ...options,
    fetchOptions: { ...options.fetchOptions, baseURL: inject(BETTER_AUTH_ENDPOINT) },
  })
}
