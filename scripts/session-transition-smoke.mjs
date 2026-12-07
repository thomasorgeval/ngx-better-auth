import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { test } from 'node:test'
import '@angular/compiler'
import { createEnvironmentInjector, Injector, runInInjectionContext } from '@angular/core'
import { RedirectCommand, Router, UrlTree } from '@angular/router'
import { twoFactorClient } from 'better-auth/client/plugins'
import {
  AuthService,
  TwoFactorService,
  injectLoginFlow,
  injectSignUpFlow,
  provideBetterAuth,
  redirectUnauthorizedTo,
} from 'ngx-better-auth'
import { firstValueFrom, timeout } from 'rxjs'

const user = { id: 'ada', email: 'ada@example.com' }
const session = { id: 'session-id', userId: user.id, token: 'session-token' }
const authenticated = { user, session }
const login = new RedirectCommand(new UrlTree())

function createAuth(context, handlers, providers = [], plugins = []) {
  const injector = createEnvironmentInjector(
    [
      { provide: Router, useValue: {} },
      provideBetterAuth({
        baseURL: 'https://auth.example.com',
        plugins,
        fetchOptions: {
          customFetchImpl(url, options) {
            const path = new URL(url).pathname.replace('/api/auth', '')
            assert.ok(handlers[path], `Unexpected request ${path}`)
            return handlers[path](options)
          },
        },
      }),
      ...providers,
    ],
    Injector.NULL,
  )
  context.after(() => injector.destroy())
  return injector
}

function firstResult(observable) {
  return firstValueFrom(observable.pipe(timeout(1000)))
}

test('a route guard allows navigation as soon as email sign-in completes', async (context) => {
  let currentSession = null
  const injector = createAuth(context, {
    '/get-session': () => Response.json(currentSession),
    '/sign-in/email': () => {
      currentSession = authenticated
      return Response.json({ user, token: session.token, redirect: false })
    },
  })
  const auth = injector.get(AuthService)
  await auth.refreshSession()

  assert.deepEqual(await firstResult(auth.signInEmail({ email: user.email, password: 'password' })), {
    user,
    token: session.token,
    redirect: false,
    session,
  })

  assert.equal(await firstResult(runInInjectionContext(injector, redirectUnauthorizedTo(login))), true)
})

test('the login flow supports email sign-in without the two-factor plugin', async (context) => {
  let currentSession = null
  const credentials = { email: user.email, password: 'password' }
  const injector = createAuth(context, {
    '/get-session': () => Response.json(currentSession),
    '/sign-in/email': ({ body }) => {
      assert.deepEqual(JSON.parse(body), credentials)
      currentSession = authenticated
      return Response.json({ user, token: session.token, redirect: false })
    },
  })
  const flow = runInInjectionContext(injector, injectLoginFlow)
  const otherFlow = runInInjectionContext(injector, injectLoginFlow)

  await flow.signIn(credentials)

  assert.deepEqual(flow.state(), { step: 'authenticated', pending: false, error: null })
  assert.equal(otherFlow.state().step, 'credentials')
  assert.deepEqual(injector.get(AuthService).session(), authenticated)
})

test('the login flow sends OTP once per selection and keeps the code step after a rejected code', async (context) => {
  const firstDelivery = Promise.withResolvers()
  let deliveries = 0
  let currentSession = null
  const injector = createAuth(
    context,
    {
      '/get-session': () => Response.json(currentSession),
      '/sign-in/email': () => Response.json({ twoFactorRedirect: true, twoFactorMethods: ['otp'] }),
      '/two-factor/send-otp': () => {
        deliveries++
        return deliveries === 1 ? firstDelivery.promise : Response.json({ status: true })
      },
      '/two-factor/verify-otp': ({ body }) => {
        if (JSON.parse(body).code !== '123456') {
          return Response.json({ code: 'INVALID_CODE' }, { status: 400 })
        }
        currentSession = authenticated
        return Response.json({ user, token: session.token })
      },
    },
    [],
    [twoFactorClient()],
  )
  const flow = runInInjectionContext(injector, injectLoginFlow)
  await flow.signIn({ email: user.email, password: 'password' })
  assert.deepEqual(flow.state(), { step: 'choose-method', methods: ['otp'], pending: false, error: null })

  await flow.selectMethod('totp')
  assert.equal(flow.state().step, 'choose-method')
  const send = flow.selectMethod('otp')
  assert.equal(flow.state().pending, true)
  await flow.selectMethod('otp')
  firstDelivery.resolve(Response.json({ code: 'DELIVERY_FAILED' }, { status: 400 }))
  await send
  assert.equal(deliveries, 1)
  assert.equal(flow.state().step, 'choose-method')
  assert.equal(flow.state().error.code, 'DELIVERY_FAILED')

  await flow.selectMethod('otp')
  assert.deepEqual(flow.state(), { step: 'code', methods: ['otp'], method: 'otp', pending: false, error: null })
  await flow.verifyCode({ code: '111111' })
  assert.equal(flow.state().step, 'code')
  assert.equal(flow.state().error.code, 'INVALID_CODE')
  await flow.selectMethod('otp')
  assert.equal(deliveries, 3)
  await flow.verifyCode({ code: '123456' })
  assert.equal(flow.state().step, 'authenticated')
  assert.deepEqual(injector.get(AuthService).session(), authenticated)
})

test('the login flow verifies TOTP without requesting an OTP', async (context) => {
  let currentSession = null
  const verification = { code: '123456', trustDevice: true }
  const injector = createAuth(
    context,
    {
      '/get-session': () => Response.json(currentSession),
      '/sign-in/email': () => Response.json({ twoFactorRedirect: true, twoFactorMethods: ['totp'] }),
      '/two-factor/verify-totp': ({ body }) => {
        assert.deepEqual(JSON.parse(body), verification)
        currentSession = authenticated
        return Response.json({ user, token: session.token })
      },
    },
    [],
    [twoFactorClient()],
  )
  const flow = runInInjectionContext(injector, injectLoginFlow)
  const credentials = { email: user.email, password: 'password' }

  await flow.signIn(credentials)
  await flow.selectMethod('totp')
  assert.deepEqual(flow.state(), { step: 'code', methods: ['totp'], method: 'totp', pending: false, error: null })
  flow.reset()
  assert.deepEqual(flow.state(), { step: 'credentials', pending: false, error: null })

  await flow.signIn(credentials)
  await flow.selectMethod('totp')
  await flow.verifyCode(verification)
  assert.equal(flow.state().step, 'authenticated')
  assert.deepEqual(injector.get(AuthService).session(), authenticated)
})

test('the sign-up flow suppresses duplicate submissions and waits for session confirmation', async (context) => {
  const confirmationStarted = Promise.withResolvers()
  const confirmationReply = Promise.withResolvers()
  const registration = { name: 'Ada', email: user.email, password: 'password', callbackURL: '/account' }
  let submissions = 0
  const injector = createAuth(context, {
    '/get-session': () => {
      if (!submissions) return Response.json(null)
      confirmationStarted.resolve()
      return confirmationReply.promise.then((data) => Response.json(data))
    },
    '/sign-up/email': ({ body }) => {
      assert.deepEqual(JSON.parse(body), registration)
      submissions++
      return Response.json({ user, token: session.token })
    },
  })
  const flow = runInInjectionContext(injector, injectSignUpFlow)
  const auth = injector.get(AuthService)
  await auth.refreshSession()

  const signUp = flow.signUp(registration)
  await confirmationStarted.promise
  assert.deepEqual(flow.state(), { step: 'form', pending: true, error: null })
  await flow.signUp(registration)
  assert.equal(submissions, 1)

  confirmationReply.resolve(authenticated)
  await signUp
  assert.deepEqual(flow.state(), { step: 'authenticated', pending: false, error: null })
  assert.deepEqual(auth.session(), authenticated)
})

test('the sign-up flow uses the configured verification policy when no session is created', async (context) => {
  const injector = createAuth(context, {
    '/get-session': () => Response.json(null),
    '/sign-up/email': ({ body }) => {
      if (JSON.parse(body).password === 'short') {
        return Response.json({ code: 'PASSWORD_TOO_SHORT' }, { status: 400 })
      }
      return Response.json({ user: { ...user, emailVerified: false }, token: null })
    },
  })
  const manualSignIn = runInInjectionContext(injector, injectSignUpFlow)
  const verificationRequired = runInInjectionContext(injector, () =>
    injectSignUpFlow({ requireEmailVerification: true }),
  )
  const registration = { name: 'Ada', email: user.email, password: 'password' }

  await verificationRequired.signUp({ ...registration, password: 'short' })
  assert.equal(verificationRequired.state().step, 'form')
  assert.equal(verificationRequired.state().pending, false)
  assert.equal(verificationRequired.state().error.code, 'PASSWORD_TOO_SHORT')

  await verificationRequired.signUp(registration)
  assert.deepEqual(verificationRequired.state(), { step: 'verify-email', pending: false, error: null })
  assert.deepEqual(manualSignIn.state(), { step: 'form', pending: false, error: null })

  await manualSignIn.signUp(registration)
  assert.deepEqual(manualSignIn.state(), { step: 'sign-in', pending: false, error: null })
})

test('verifying a second factor makes the session available to the route guard', async (context) => {
  let currentSession = null
  const injector = createAuth(
    context,
    {
      '/get-session': () => Response.json(currentSession),
      '/two-factor/verify-otp': () => {
        currentSession = authenticated
        return Response.json({ user, token: session.token })
      },
    },
    [TwoFactorService],
    [twoFactorClient()],
  )
  await injector.get(AuthService).refreshSession()

  assert.deepEqual(await firstResult(injector.get(TwoFactorService).verifyOtp({ code: '123456' })), { status: true })
  assert.equal(await firstResult(runInInjectionContext(injector, redirectUnauthorizedTo(login))), true)
})

test('TOTP enrollment confirms the rotated session for the same user', async (context) => {
  const enrollingUser = { ...user, twoFactorEnabled: false }
  const enrolled = {
    user: { ...user, twoFactorEnabled: true },
    session: { ...session, token: 'rotated-session-token' },
  }
  let currentSession = { user: enrollingUser, session }
  const injector = createAuth(
    context,
    {
      '/get-session': () => Response.json(currentSession),
      '/two-factor/verify-totp': () => {
        currentSession = enrolled
        return Response.json({ user: enrollingUser, token: session.token })
      },
    },
    [TwoFactorService],
    [twoFactorClient()],
  )
  const auth = injector.get(AuthService)
  await auth.refreshSession()

  assert.deepEqual(await firstResult(injector.get(TwoFactorService).verifyTotp({ code: '123456' })), { status: true })
  assert.deepEqual(auth.session(), enrolled)
})

test('a transient session error after TOTP verification retries only the session lookup', async (context) => {
  let submissions = 0
  let confirmationLookups = 0
  const injector = createAuth(
    context,
    {
      '/get-session': () => {
        if (!submissions) return Response.json(null)
        if (++confirmationLookups === 1) return Response.json({ message: 'Session unavailable' }, { status: 503 })
        return Response.json(authenticated)
      },
      '/two-factor/verify-totp': () => {
        submissions++
        return Response.json({ user, token: session.token })
      },
    },
    [TwoFactorService],
    [twoFactorClient()],
  )
  const auth = injector.get(AuthService)
  await auth.refreshSession()

  assert.deepEqual(await firstResult(injector.get(TwoFactorService).verifyTotp({ code: '123456' })), { status: true })
  assert.deepEqual(auth.session(), authenticated)
  assert.equal(submissions, 1)
  assert.equal(confirmationLookups, 2)
})

test('account deletion clears the shared session before reporting success', async (context) => {
  let currentSession = authenticated
  const injector = createAuth(context, {
    '/get-session': () => Response.json(currentSession),
    '/delete-user': ({ body }) => {
      assert.deepEqual(JSON.parse(body), { token: 'deletion-token' })
      currentSession = null
      return Response.json({ success: true, message: 'User deleted' })
    },
  })
  const auth = injector.get(AuthService)
  await auth.refreshSession()

  assert.deepEqual(await firstResult(auth.deleteUser({ token: 'deletion-token' })), {
    success: true,
    message: 'User deleted',
  })
  assert.equal(await firstResult(auth.isLoggedIn$()), false)
})

test('a transient session error after sign-out retries only the session lookup', async (context) => {
  let submissions = 0
  let confirmationLookups = 0
  const injector = createAuth(context, {
    '/get-session': () => {
      if (!submissions) return Response.json(authenticated)
      if (++confirmationLookups === 1) return Response.json({ message: 'Session unavailable' }, { status: 503 })
      return Response.json(null)
    },
    '/sign-out': () => {
      submissions++
      return Response.json({ success: true })
    },
  })
  const auth = injector.get(AuthService)
  await auth.refreshSession()

  assert.equal(await firstResult(auth.signOut()), null)
  assert.equal(auth.sessionStatus(), 'unauthenticated')
  assert.equal(submissions, 1)
  assert.equal(confirmationLookups, 2)
})

test('sign-out surfaces a persistent confirmation error even when the cached session is absent', async (context) => {
  let signedOut = false
  let confirmationLookups = 0
  const injector = createAuth(context, {
    '/get-session': () => {
      if (!signedOut) return Response.json(null)
      confirmationLookups++
      return Response.json({ message: 'Session unavailable' }, { status: 503 })
    },
    '/sign-out': () => {
      signedOut = true
      return Response.json({ success: true })
    },
  })
  const auth = injector.get(AuthService)
  await auth.refreshSession()

  await assert.rejects(firstResult(auth.signOut()), { status: 503, message: 'Session unavailable' })
  assert.equal(confirmationLookups, 2)
})

test('sign-out succeeds when a session lookup from before the command fails', { timeout: 1000 }, async (context) => {
  const earlierLookupStarted = Promise.withResolvers()
  const earlierReply = Promise.withResolvers()
  let currentSession = authenticated
  let holdNextLookup = false
  const injector = createAuth(context, {
    '/get-session': () => {
      if (holdNextLookup) {
        holdNextLookup = false
        earlierLookupStarted.resolve()
        return earlierReply.promise
      }
      return Response.json(currentSession)
    },
    '/sign-out': () => {
      currentSession = null
      setTimeout(() => earlierReply.resolve(Response.json({ message: 'Obsolete lookup' }, { status: 503 })), 0)
      return Response.json({ success: true })
    },
  })
  const auth = injector.get(AuthService)
  await auth.refreshSession()
  holdNextLookup = true
  const earlierLookup = auth.refreshSession()
  await earlierLookupStarted.promise

  await Promise.all([
    earlierLookup,
    firstResult(auth.signOut()).then((value) => {
      assert.equal(value, null)
      assert.equal(auth.sessionStatus(), 'unauthenticated')
    }),
  ])
})

test('a superseded refresh waits for the lookup that replaces it', { timeout: 1000 }, async (context) => {
  const lookupStarted = Promise.withResolvers()
  const serverReply = Promise.withResolvers()
  const injector = createAuth(context, {
    '/get-session': ({ signal }) =>
      new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true })
        serverReply.promise.then((data) => resolve(Response.json(data)))
        lookupStarted.resolve()
      }),
  })
  const auth = injector.get(AuthService)
  let sessionAfterRefresh
  const firstRefresh = auth.refreshSession().then(() => (sessionAfterRefresh = auth.session()))
  await lookupStarted.promise
  const secondRefresh = auth.refreshSession()
  await setImmediate()
  serverReply.resolve(authenticated)
  await Promise.all([firstRefresh, secondRefresh])

  assert.deepEqual(sessionAfterRefresh, authenticated)
})
