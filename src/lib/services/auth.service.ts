import { computed, inject, Injectable } from '@angular/core'
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop'
import type { BetterFetchError } from 'better-auth/client'
import { defer, filter, first, map, Observable, of, shareReplay, switchMap } from 'rxjs'
import { MainService, type PasswordSignInResult } from './main.service'
import { Provider, Session, User } from '../models'
import { BetterAuthFetchOptions } from './plugins/captcha.service'

type SessionState = {
  data: { user: User; session: Session } | null
  error: BetterFetchError | Error | null
  isPending: boolean
  isRefetching: boolean
}

export type SessionStatus = 'pending' | 'authenticated' | 'unauthenticated' | 'error'

type ProviderRedirect = { url: string; redirect: boolean }
type IdTokenSignIn = { redirect: false; token: string; user: User; url?: undefined }

export type SignInEmailResult = PasswordSignInResult

export type SignUpEmailResult =
  | { token: null; user: User; session: null }
  | { token: string; user: User; session: Session }

export type SignInProviderResult = ProviderRedirect | (IdTokenSignIn & { session: Session })

export type DeleteUserResult = { success: true; message: 'User deleted' | 'Verification email sent' }

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly mainService = inject(MainService)

  private readonly client = this.mainService.authClient

  private readonly sessionUpdates$ = new Observable<SessionState>((subscriber) => {
    const unsubscribe = this.client.useSession.subscribe((value: SessionState) => subscriber.next(value))

    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe()
        return
      }

      unsubscribe?.unsubscribe?.()
    }
  }).pipe(takeUntilDestroyed(), shareReplay({ bufferSize: 1, refCount: true }))

  private readonly sessionSnapshot = toSignal(this.sessionUpdates$, {
    initialValue: { data: null, error: null, isPending: true, isRefetching: false },
  })

  /** Current authenticated session, once resolved successfully. */
  readonly session = computed(() => {
    const snapshot = this.sessionSnapshot()
    return snapshot.isPending || snapshot.error ? null : snapshot.data
  })

  readonly user = computed(() => this.session()?.user ?? null)
  readonly isLoggedIn = computed(() => !!this.session()?.session)

  /** Distinguishes a pending lookup, a resolved session, a guest, and a failed lookup. */
  readonly sessionStatus = computed<SessionStatus>(() => {
    const snapshot = this.sessionSnapshot()
    if (snapshot.isPending) return 'pending'
    if (snapshot.error) return 'error'
    return this.isLoggedIn() ? 'authenticated' : 'unauthenticated'
  })

  readonly sessionError = computed(() => this.sessionSnapshot().error)
  readonly isSessionRefetching = computed(() => this.sessionSnapshot().isRefetching)

  /** Emits after the session is resolved. A failed lookup emits `null` for guards. */
  readonly sessionState$ = this.sessionUpdates$.pipe(
    filter((snapshot) => !snapshot.isPending),
    map((snapshot) => (snapshot.error ? null : snapshot.data)),
  )

  /**
   * Asynchronously checks if the user is authenticated.
   * Ideal for route guards.
   * @returns An Observable that emits true for an active session, and false otherwise.
   */
  isLoggedIn$(): Observable<boolean> {
    return this.sessionState$.pipe(map((session) => !!session?.session))
  }

  /** Returns the authenticated session or the two-factor challenge to complete. */
  signInEmail(data: {
    email: string
    password: string
    rememberMe?: boolean
    fetchOptions?: BetterAuthFetchOptions
  }): Observable<SignInEmailResult> {
    return this.mainService.signInWithPassword(() => this.client.signIn.email(data), data.fetchOptions)
  }

  /**
   * Sign up a new user using email and password.
   *
   * Token and session are null when no session was created. Username fields are available with the username plugin.
   */
  signUpEmail(data: {
    name: string
    email: string
    password: string
    username?: string
    displayUsername?: string
    image?: string
    callbackURL?: string
    rememberMe?: boolean
    fetchOptions?: BetterAuthFetchOptions
  }): Observable<SignUpEmailResult> {
    return this.mainService
      .read<{ token: string | null; user: User }>(() => this.client.signUp.email(data), data.fetchOptions)
      .pipe(
        switchMap(({ token, user }) => {
          if (token === null) {
            return of({ token, user, session: null })
          }

          return this.mainService.withSession({ token, user })
        }),
      )
  }

  /** Returns the provider URL or the authenticated session when signing in with an ID token. */
  signInProvider(data: {
    provider: Provider
    callbackURL?: string
    disableRedirect?: boolean
    errorCallbackURL?: string
    idToken?: {
      token: string
      nonce?: string
      accessToken?: string
      refreshToken?: string
      expiresAt?: number
      user?: {
        name?: { firstName?: string; lastName?: string }
        email?: string
      }
    }
    loginHint?: string
    newUserCallbackURL?: string
    requestSignUp?: boolean
    scopes?: string[]
    additionalParams?: Record<string, string>
    additionalData?: Record<string, unknown>
  }): Observable<SignInProviderResult> {
    return this.mainService
      .read<ProviderRedirect | IdTokenSignIn>(() =>
        this.client.signIn.social({
          ...data,
          callbackURL: data.callbackURL ?? (typeof window === 'undefined' ? undefined : window.location.origin),
        }),
      )
      .pipe(switchMap((result) => ('token' in result ? this.mainService.withSession(result) : of(result))))
  }

  signOut(): Observable<null> {
    return this.mainService
      .read(() => this.client.signOut())
      .pipe(
        switchMap(async () => {
          const previousSession = this.sessionSnapshot()
          if (previousSession.isRefetching) {
            // Replace any request made with the session cookie from before sign-out.
            await this.mainService.client.useSession.get().refetch()
          }
          return previousSession
        }),
        switchMap((previousSession) =>
          this.sessionUpdates$.pipe(
            first(
              (state) =>
                !state.isPending &&
                !state.isRefetching &&
                (state.error ? state !== previousSession : state.data === null),
            ),
          ),
        ),
        map((state) => {
          if (state.error) {
            throw state.error
          }
          return null
        }),
      )
  }

  sendVerificationEmail(data: { email: string; callbackURL?: string }): Observable<{ status: boolean }> {
    return defer(() => this.client.sendVerificationEmail(data)).pipe(
      map((data) => this.mainService.mapData<{ status: boolean }>(data as any)),
    )
  }

  requestPasswordReset(data: {
    email: string
    redirectTo?: string
    fetchOptions?: BetterAuthFetchOptions
  }): Observable<{ status: boolean }> {
    return this.mainService.read<{ status: boolean }>(() => this.client.requestPasswordReset(data), data.fetchOptions)
  }

  resetPassword(data: { newPassword: string; token: string }): Observable<{ status: boolean }> {
    return defer(() => this.client.resetPassword(data)).pipe(
      map((data) => this.mainService.mapData<{ status: boolean }>(data as any)),
    )
  }

  verifyEmail(data: { token: string; callbackURL?: string }): Observable<void | { status: boolean }> {
    return defer(() => this.client.verifyEmail({ query: data })).pipe(
      map((data) => this.mainService.mapData<void | { status: boolean }>(data as any)),
    )
  }

  verifyPassword(data: { password: string }): Observable<{ status: boolean }> {
    return defer(() => this.client.verifyPassword(data)).pipe(
      map((data) => this.mainService.mapData<{ status: boolean }>(data as any)),
    )
  }

  setPassword(data: { newPassword: string }): Observable<{ status: boolean }> {
    return defer(() => this.client.setPassword(data)).pipe(
      map((data) => this.mainService.mapData<{ status: boolean }>(data as any)),
    )
  }

  changePassword(data: { currentPassword: string; newPassword: string; revokeOtherSessions?: boolean }): Observable<{
    token: string | null
    user: User
  }> {
    return defer(() => this.client.changePassword(data)).pipe(
      map((data) => this.mainService.mapData<{ token: string | null; user: User }>(data as any)),
    )
  }

  changeEmail(data: { newEmail: string; callbackURL?: string }): Observable<{ status: boolean }> {
    return defer(() => this.client.changeEmail(data)).pipe(
      map((data) => this.mainService.mapData<{ status: boolean }>(data as any)),
    )
  }

  updateUser(
    data: Partial<{
      name: string
      image: string
      username: string
      displayUsername: string
      [key: string]: any
    }>,
  ): Observable<{ status: boolean }> {
    return defer(() => this.client.updateUser(data)).pipe(
      map((data) => this.mainService.mapData<{ status: boolean }>(data as any)),
    )
  }

  /** Reports whether the account was deleted or the confirmation email was sent. */
  deleteUser(data?: { callbackURL?: string; token?: string; password?: string }): Observable<DeleteUserResult> {
    return this.mainService.read<DeleteUserResult>(() => this.client.deleteUser(data))
  }
}
