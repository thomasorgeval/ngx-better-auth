import { inject, Injectable } from '@angular/core'
import { defer, type Observable } from 'rxjs'
import { validatePlugin } from '../../utils/validate-plugin'
import { MainService } from '../main.service'
import { BetterAuthFetchOptions } from './captcha.service'
import type { Session, User } from '../../models'

export type MagicLinkVerification = { token: string; user: User; session: Session }

export type MagicLinkVerificationResponse<T = unknown> =
  | { data: T; error: null }
  | { data: null; error: { status: number; statusText: string; code?: string; message?: string } }

@Injectable({ providedIn: 'root' })
export class MagicLinkService {
  private readonly mainService = inject(MainService)

  magicLink: any

  constructor() {
    const client = this.mainService.authClient as { magicLink?: any }
    validatePlugin(client, 'magicLink')
    this.magicLink = client.magicLink
  }

  signIn(data: {
    email: string
    name?: string
    callbackURL?: string
    newUserCallbackURL?: string
    errorCallbackURL?: string
    fetchOptions?: BetterAuthFetchOptions
  }) {
    return defer(() => (this.mainService.authClient.signIn as any).magicLink(data))
  }

  /**
   * Verifies the token via GET. Better Auth returns the session on direct success
   * or a redirect whose destination determines the response body.
   */
  verify(data: {
    token: string
    callbackURL?: undefined
  }): Observable<MagicLinkVerificationResponse<MagicLinkVerification | string | Blob | null>>
  verify(data: { token: string; callbackURL?: string }): Observable<MagicLinkVerificationResponse>
  verify(data: { token: string; callbackURL?: string }): Observable<MagicLinkVerificationResponse> {
    return defer((): Promise<MagicLinkVerificationResponse> => this.magicLink.verify({ query: data }))
  }
}
