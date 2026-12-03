import assert from 'node:assert/strict'
import '@angular/compiler'
import { createEnvironmentInjector, Injector, ɵINJECTOR_SCOPE } from '@angular/core'
import { twoFactorClient } from 'better-auth/client/plugins'
import { AuthService, GenericOauthService, TwoFactorService, provideBetterAuth } from 'ngx-better-auth'
import { firstValueFrom, timeout, toArray } from 'rxjs'

const credentials = { email: 'ada@example.com', password: 'password' }
const user = { id: 'ada', name: 'Ada', email: credentials.email }
const session = { id: 'session-id', userId: user.id, token: 'session-token' }
const signedIn = { user, token: session.token, redirect: false }
const challenge = { twoFactorRedirect: true, twoFactorMethods: ['totp', 'otp'] }
const redirect = { url: 'https://provider.example.com/authorize', redirect: false }
const replies = []

const injector = createEnvironmentInjector(
  [
    // The smoke fixture has no bootstrapped Angular application.
    { provide: ɵINJECTOR_SCOPE, useValue: 'root' },
    provideBetterAuth({
      baseURL: 'https://app.example.com',
      plugins: [twoFactorClient()],
      fetchOptions: {
        async customFetchImpl(url, options) {
          const reply = replies.shift()
          assert.equal(new URL(url).pathname, '/api/auth' + reply?.path)
          if (reply.body) {
            assert.deepEqual(JSON.parse(options.body), reply.body)
          }
          return Response.json(reply.data, { status: reply.status })
        },
      },
    }),
  ],
  Injector.NULL,
)

function respond(path, data, { status = 200, body } = {}) {
  replies.push({ path, data, status, body })
}

function emissions(result) {
  return firstValueFrom(result.pipe(timeout(1000), toArray()))
}

try {
  const auth = injector.get(AuthService)
  const genericOauth = injector.get(GenericOauthService)
  const twoFactor = injector.get(TwoFactorService)
  const registration = { name: 'Ada', ...credentials }

  respond('/sign-up/email', { user, token: null }, { body: registration })
  assert.deepEqual(await emissions(auth.signUpEmail(registration)), [{ user, token: null, session: null }])

  respond('/sign-up/email', { user, token: session.token })
  respond('/get-session', { user, session })
  assert.deepEqual(await emissions(auth.signUpEmail(registration)), [{ user, token: session.token, session }])

  respond('/sign-in/email', signedIn)
  respond('/get-session', { user, session })
  assert.deepEqual(await emissions(auth.signInEmail(credentials)), [{ ...signedIn, session }])

  respond('/sign-in/email', signedIn)
  respond('/get-session', null)
  await assert.rejects(emissions(auth.signInEmail(credentials)), /did not return the session created by this request/)

  respond('/sign-in/email', challenge)
  assert.deepEqual(await emissions(auth.signInEmail(credentials)), [challenge])

  respond('/sign-in/social', redirect, { body: { provider: 'custom', callbackURL: '/account', disableRedirect: true } })
  assert.deepEqual(
    await emissions(genericOauth.signIn({ providerId: 'custom', callbackURL: '/account', disableRedirect: true })),
    [redirect],
  )

  respond('/sign-in/social', signedIn)
  respond('/get-session', { user, session })
  assert.deepEqual(
    await emissions(
      auth.signInProvider({ provider: 'google', callbackURL: '/account', idToken: { token: 'id-token' } }),
    ),
    [{ ...signedIn, session }],
  )

  for (const [path, verify] of [
    ['/two-factor/verify-totp', (data) => twoFactor.verifyTotp(data)],
    ['/two-factor/verify-otp', (data) => twoFactor.verifyOtp(data)],
  ]) {
    respond(path, { code: 'INVALID_CODE', message: 'Invalid code' }, { status: 400 })
    await assert.rejects(emissions(verify({ code: '111111' })), { code: 'INVALID_CODE', status: 400 })

    respond(path, { user, token: session.token })
    assert.deepEqual(await emissions(verify({ code: '123456' })), [{ status: true }])
  }

  assert.deepEqual(replies, [])
} finally {
  injector.destroy()
}

console.log('auth command contracts ok')
