import { inject, InjectionToken, makeEnvironmentProviders, type EnvironmentProviders } from '@angular/core'
import { type AuthClient, type BetterAuthClientOptions } from 'better-auth/client'
import {
  BETTER_AUTH_CLIENT,
  BETTER_AUTH_CONFIG_TOKEN,
  createConfiguredAuthClient,
  resolveConfig,
} from './better-auth-config'
import { AuthService } from './services/auth.service'

export { BETTER_AUTH_CONFIG_TOKEN }

export function provideBetterAuth(options: BetterAuthClientOptions = {}): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: BETTER_AUTH_CONFIG_TOKEN, useFactory: () => resolveConfig(options) },
    AuthService,
  ])
}

/** Provides auth services and a token for the same client with its configured plugin types. */
export function configureBetterAuth<Options extends BetterAuthClientOptions>(
  options: Options,
): { providers: EnvironmentProviders; client: InjectionToken<AuthClient<Options>> } {
  const client = new InjectionToken<AuthClient<Options>>('TYPED_BETTER_AUTH_CLIENT')
  const providers = makeEnvironmentProviders([
    provideBetterAuth(options),
    {
      provide: client,
      useFactory: () => createConfiguredAuthClient(inject(BETTER_AUTH_CONFIG_TOKEN) as Options),
    },
    { provide: BETTER_AUTH_CLIENT, useExisting: client },
  ])

  return { providers, client }
}
