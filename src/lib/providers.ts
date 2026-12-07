import { InjectionToken, makeEnvironmentProviders, type EnvironmentProviders } from '@angular/core'
import { type AuthClient, type BetterAuthClientOptions } from 'better-auth/client'
import {
  BETTER_AUTH_CLIENT,
  BETTER_AUTH_CONFIG_TOKEN,
  BETTER_AUTH_ENDPOINT,
  injectBetterAuthClient,
  injectBetterAuthEndpoint,
  resolveConfig,
} from './better-auth-config'
import { AccountService } from './services/account.service'
import { AuthService } from './services/auth.service'
import { MainService } from './services/main.service'
import { TwoFactorService } from './services/plugins/two-factor.service'
import { SessionService } from './services/session.service'

export { BETTER_AUTH_CONFIG_TOKEN }

export function provideBetterAuth(options: BetterAuthClientOptions = {}): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: BETTER_AUTH_CONFIG_TOKEN, useFactory: () => resolveConfig(options) },
    { provide: BETTER_AUTH_ENDPOINT, useFactory: injectBetterAuthEndpoint },
    { provide: BETTER_AUTH_CLIENT, useFactory: injectBetterAuthClient },
    MainService,
    AuthService,
    AccountService,
    SessionService,
    TwoFactorService,
  ])
}

/** Provides auth services and a token for the same client with its configured plugin types. */
export function configureBetterAuth<Options extends BetterAuthClientOptions>(
  options: Options,
): { providers: EnvironmentProviders; client: InjectionToken<AuthClient<Options>> } {
  const client = new InjectionToken<AuthClient<Options>>('TYPED_BETTER_AUTH_CLIENT')
  const providers = makeEnvironmentProviders([
    provideBetterAuth(options),
    { provide: client, useExisting: BETTER_AUTH_CLIENT },
  ])

  return { providers, client }
}
