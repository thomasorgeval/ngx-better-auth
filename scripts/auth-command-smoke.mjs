import assert from 'node:assert/strict'
import '@angular/compiler'
import { HttpClient } from '@angular/common/http'
import { createEnvironmentInjector, Injector, ɵINJECTOR_SCOPE } from '@angular/core'
import { emailOTPClient, twoFactorClient, usernameClient } from 'better-auth/client/plugins'
import {
  AuthService,
  EmailOtpService,
  GenericOauthService,
  TwoFactorService,
  UsernameService,
  provideBetterAuth,
} from 'ngx-better-auth'
import { firstValueFrom, timeout, toArray } from 'rxjs'

const credentials = { email: 'ada@example.com', password: 'password' }
const user = { id: 'ada', name: 'Ada', email: credentials.email }
const session = { id: 'session-id', userId: user.id, token: 'session-token' }
const signedIn = { user, token: session.token, redirect: false }
const challenge = { twoFactorRedirect: true, twoFactorMethods: ['totp', 'otp'] }
const redirect = { url: 'https://provider.example.com/authorize', redirect: false }
const replies = []
let finished = false

const injector = createEnvironmentInjector(
  [
    // The smoke fixture has no bootstrapped Angular application.
    { provide: ɵINJECTOR_SCOPE, useValue: 'root' },
    { provide: HttpClient, useValue: {} },
    provideBetterAuth({
      baseURL: 'https://app.example.com',
      plugins: [emailOTPClient(), twoFactorClient(), usernameClient()],
      fetchOptions: {
        async customFetchImpl(url, options) {
          const path = new URL(url).pathname
          // Better Auth can schedule a session refresh after the command completes.
          if (finished && path === '/api/auth/get-session') {
            return Response.json(null)
          }
          const reply = replies.shift()
          assert.equal(path, '/api/auth' + reply?.path)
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
  const emailOtp = injector.get(EmailOtpService)
  const genericOauth = injector.get(GenericOauthService)
  const twoFactor = injector.get(TwoFactorService)
  const username = injector.get(UsernameService)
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

  const usernameCredentials = { username: 'ada', password: credentials.password }
  const invalidCredentials = { code: 'INVALID_USERNAME_OR_PASSWORD', message: 'Invalid username or password' }
  respond('/sign-in/username', invalidCredentials, { status: 401, body: usernameCredentials })
  await assert.rejects(emissions(username.signInUsername(usernameCredentials)), { ...invalidCredentials, status: 401 })

  respond('/sign-in/username', signedIn)
  respond('/get-session', { user, session })
  assert.deepEqual(
    await emissions(username.signIn({ login: usernameCredentials.username, password: credentials.password })),
    [{ ...signedIn, session }],
  )

  respond('/sign-in/username', challenge)
  assert.deepEqual(await emissions(username.signInUsername(usernameCredentials)), [challenge])

  const emailOtpCredentials = { email: credentials.email, otp: '123456' }
  respond('/sign-in/email-otp', { code: 'INVALID_OTP', message: 'Invalid OTP' }, { status: 400 })
  await assert.rejects(emissions(emailOtp.signInEmailOtp(emailOtpCredentials)), { code: 'INVALID_OTP', status: 400 })

  respond('/sign-in/email-otp', { user, token: session.token }, { body: emailOtpCredentials })
  respond('/get-session', { user, session })
  assert.deepEqual(await emissions(emailOtp.signInEmailOtp(emailOtpCredentials)), [
    { user, token: session.token, session },
  ])

  const confirmationSent = { success: true, message: 'Verification email sent' }
  respond('/delete-user', confirmationSent)
  assert.deepEqual(await emissions(auth.deleteUser()), [confirmationSent])

  const confirmation = { token: 'deletion-token' }
  const deleted = { success: true, message: 'User deleted' }
  respond('/delete-user', deleted, { body: confirmation })
  assert.deepEqual(await emissions(auth.deleteUser(confirmation)), [deleted])

  respond('/delete-user', { code: 'INVALID_PASSWORD', message: 'Invalid password' }, { status: 400 })
  await assert.rejects(emissions(auth.deleteUser({ password: 'wrong-password' })), {
    code: 'INVALID_PASSWORD',
    status: 400,
  })

  assert.deepEqual(replies, [])
} finally {
  finished = true
  injector.destroy()
}

console.log('auth command contracts ok')
