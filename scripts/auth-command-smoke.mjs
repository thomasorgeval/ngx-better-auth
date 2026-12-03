import assert from 'node:assert/strict'
import '@angular/compiler'
import {
  ApplicationRef,
  createEnvironmentInjector,
  inject,
  Injector,
  provideZonelessChangeDetection,
  runInInjectionContext,
  signal,
  ɵINJECTOR_SCOPE,
} from '@angular/core'
import { DefaultUrlSerializer, RedirectCommand, Router, UrlTree } from '@angular/router'
import {
  adminClient,
  emailOTPClient,
  magicLinkClient,
  organizationClient,
  twoFactorClient,
  usernameClient,
} from 'better-auth/client/plugins'
import {
  AdminService,
  AuthService,
  EmailOtpService,
  GenericOauthService,
  MagicLinkService,
  OrganizationService,
  SessionService,
  TwoFactorService,
  UsernameService,
  canActivate,
  configureBetterAuth,
  redirectUnauthorizedTo,
} from 'ngx-better-auth'
import { firstValueFrom, ReplaySubject, timeout, toArray } from 'rxjs'

const credentials = { email: 'ada@example.com', password: 'password' }
const user = { id: 'ada', name: 'Ada', email: credentials.email }
const session = { id: 'session-id', userId: user.id, token: 'session-token' }
const signedIn = { user, token: session.token, redirect: false }
const challenge = { twoFactorRedirect: true, twoFactorMethods: ['totp', 'otp'] }
const redirect = { url: 'https://provider.example.com/authorize', redirect: false }
const replies = []
let finished = false
let sessionStreamCompleted = false

const configuredAuth = configureBetterAuth({
  baseURL: 'https://app.example.com',
  plugins: [
    adminClient(),
    emailOTPClient(),
    magicLinkClient(),
    organizationClient(),
    twoFactorClient(),
    usernameClient(),
  ],
  fetchOptions: {
    async customFetchImpl(url, options) {
      const request = new URL(url)
      // Better Auth can schedule a session refresh after the command completes.
      if (finished && request.pathname === '/api/auth/get-session') {
        return Response.json(null)
      }
      const reply = replies.shift()
      assert.equal(request.pathname, '/api/auth' + reply?.path)
      if (reply.method) {
        assert.equal(options.method, reply.method)
      }
      if (reply.query) {
        assert.deepEqual(Object.fromEntries(request.searchParams), reply.query)
      }
      if (reply.body) {
        assert.deepEqual(JSON.parse(options.body), reply.body)
      }
      if (reply.handle) {
        return reply.handle(options)
      }
      return Response.json(reply.data, { status: reply.status })
    },
  },
})

const urlSerializer = new DefaultUrlSerializer()
const injector = createEnvironmentInjector(
  [
    // The smoke fixture has no bootstrapped Angular application.
    { provide: ɵINJECTOR_SCOPE, useValue: 'root' },
    { provide: Router, useValue: { parseUrl: (url) => urlSerializer.parse(url) } },
    provideZonelessChangeDetection(),
    configuredAuth.providers,
  ],
  Injector.NULL,
)

function respond(path, data, { status = 200, body, query, method, handle } = {}) {
  replies.push({ path, data, status, body, query, method, handle })
}

function pendingResponse(path, body, method = 'POST') {
  const started = new ReplaySubject(1)
  respond(path, undefined, {
    method,
    body,
    handle({ signal }) {
      started.next(signal)
      return new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      })
    },
  })
  return firstValueFrom(started.pipe(timeout(1000)))
}

function emissions(result) {
  return firstValueFrom(result.pipe(timeout(1000), toArray()))
}

try {
  const client = injector.get(configuredAuth.client)
  const sessionAtom = client.useSession
  const admin = injector.get(AdminService)
  const app = injector.get(ApplicationRef)
  const magicLink = injector.get(MagicLinkService)
  const organizations = injector.get(OrganizationService)
  const adminParams = {
    searchField: 'email',
    searchValue: 'ada+',
    searchOperator: 'starts_with',
    limit: 5,
    offset: 10,
    sortBy: 'email',
    sortDirection: 'desc',
    filterField: 'emailVerified',
    filterOperator: 'eq',
    filterValue: false,
  }
  const adminQuery = { ...adminParams, limit: '5', offset: '10', filterValue: 'false' }
  const users = { users: [user], total: 11, limit: 5, offset: 10 }
  respond('/admin/list-users', users, { method: 'GET', query: adminQuery })
  assert.deepEqual(await emissions(admin.listUsers(adminParams)), [users])

  respond('/admin/list-users', users, { method: 'GET', query: { ...adminQuery, searchOperator: 'ends_with' } })
  const usersResource = runInInjectionContext(injector, () =>
    admin.usersResource(() => ({ ...adminParams, searchOperator: 'end_with' })),
  )
  await app.whenStable()
  assert.deepEqual(usersResource.value(), users)
  usersResource.destroy()

  const resourceInjector = createEnvironmentInjector([], injector)
  try {
    const userId = signal(undefined)
    const sessions = admin.userSessionsResource(() => (userId() ? { userId: userId() } : undefined), resourceInjector)
    await app.whenStable()
    assert.equal(sessions.status(), 'idle')

    const firstStarted = pendingResponse('/admin/list-user-sessions', { userId: 'first' })
    userId.set('first')
    const firstLoad = await firstStarted

    const secondStarted = pendingResponse('/admin/list-user-sessions', { userId: 'second' })
    userId.set('second')
    const secondLoad = await secondStarted
    assert.equal(firstLoad.aborted, true)
    assert.equal(secondLoad.aborted, false)

    resourceInjector.destroy()
    assert.equal(secondLoad.aborted, true)
  } finally {
    if (!resourceInjector.destroyed) {
      resourceInjector.destroy()
    }
  }

  const sessionResourceInjector = createEnvironmentInjector([], injector)
  try {
    const requestStarted = pendingResponse('/list-sessions', undefined, 'GET')
    const sessions = injector.get(SessionService)
    runInInjectionContext(sessionResourceInjector, () => sessions.sessionsResource())
    const signal = await requestStarted
    assert.equal(signal.aborted, false)
    sessionResourceInjector.destroy()
    assert.equal(signal.aborted, true)
  } finally {
    if (!sessionResourceInjector.destroyed) {
      sessionResourceInjector.destroy()
    }
  }

  const organization = { id: 'org-id', name: 'Acme', slug: 'acme', createdAt: new Date('2025-01-01T00:00:00Z') }
  const fullOrganization = {
    ...organization,
    members: [{ id: 'member-id', role: 'owner', organizationId: organization.id, userId: user.id, user }],
    invitations: [],
    teams: [],
  }
  respond('/organization/get-full-organization', fullOrganization, {
    method: 'GET',
    query: { organizationSlug: 'acme', membersLimit: '5' },
  })
  assert.deepEqual(await emissions(organizations.getFullOrganization({ organizationSlug: 'acme', membersLimit: 5 })), [
    fullOrganization,
  ])
  respond('/organization/get-full-organization', null, { method: 'GET', query: {} })
  assert.deepEqual(await emissions(organizations.getFullOrganization()), [null])

  respond('/organization/get-full-organization', null, { method: 'GET', query: {} })
  const organizationResource = runInInjectionContext(injector, () => organizations.fullOrganizationResource(() => ({})))
  await app.whenStable()
  assert.equal(organizationResource.value(), null)
  organizationResource.destroy()

  respond('/organization/set-active', null, { method: 'POST', body: { organizationId: null } })
  assert.deepEqual(await emissions(organizations.setActive({ organizationId: null })), [null])

  const organizationView = createEnvironmentInjector([], injector)
  try {
    const [activeOrganization, activeMember] = runInInjectionContext(organizationView, () => [
      organizations.activeOrganizationSignal(),
      organizations.activeMemberSignal(),
    ])
    const activeOrganizationAtom = client.useActiveOrganization
    const activeMemberAtom = client.useActiveMember
    const member = fullOrganization.members[0]
    activeOrganizationAtom.set({ ...activeOrganizationAtom.get(), data: fullOrganization, isPending: false })
    activeMemberAtom.set({ ...activeMemberAtom.get(), data: member, isPending: false })
    assert.deepEqual(activeOrganization().data, fullOrganization)
    assert.deepEqual(activeMember().data, member)

    organizationView.destroy()
    activeOrganizationAtom.set({ ...activeOrganizationAtom.get(), data: null })
    activeMemberAtom.set({ ...activeMemberAtom.get(), data: null })
    assert.deepEqual(activeOrganization().data, fullOrganization)
    assert.deepEqual(activeMember().data, member)
  } finally {
    if (!organizationView.destroyed) {
      organizationView.destroy()
    }
  }

  const magicToken = { token: 'magic+link' }
  const verifiedLink = { token: session.token, user, session }
  respond('/magic-link/verify', verifiedLink, { method: 'GET', query: magicToken })
  assert.deepEqual(await emissions(magicLink.verify(magicToken)), [{ data: verifiedLink, error: null }])

  const magicCallback = { ...magicToken, callbackURL: '/account' }
  const callbackBody = { redirected: true }
  respond('/magic-link/verify', callbackBody, { method: 'GET', query: magicCallback })
  assert.deepEqual(await emissions(magicLink.verify(magicCallback)), [{ data: callbackBody, error: null }])

  const auth = injector.get(AuthService)
  assert.equal(auth.sessionStatus(), 'pending')
  assert.equal(auth.session(), null)
  const forbidden = new RedirectCommand(new UrlTree(), { replaceUrl: true })
  const route = {}
  const state = { url: '/organization' }
  let redirectRequested = false
  const contextualGuard = redirectUnauthorizedTo((actualRoute, actualState) => {
    redirectRequested = true
    assert.equal(actualRoute, route)
    const login = inject(Router).parseUrl('/login')
    login.queryParams = { returnUrl: actualState.url }
    return new RedirectCommand(login)
  })
  const runGuard = () =>
    firstValueFrom(runInInjectionContext(injector, () => contextualGuard(route, state)).pipe(timeout(1000)))

  auth.sessionState$.subscribe({ complete: () => (sessionStreamCompleted = true) })
  const firstSession = firstValueFrom(auth.sessionState$.pipe(timeout(1000)))
  const allowed = runGuard()
  sessionAtom.set({ ...sessionAtom.get(), data: { user, session }, isPending: false })
  assert.deepEqual(await firstSession, { user, session })
  assert.equal(await allowed, true)
  assert.equal(redirectRequested, false)

  sessionAtom.set({ ...sessionAtom.get(), isPending: true })
  const redirected = runGuard()
  sessionAtom.set({ ...sessionAtom.get(), data: null, isPending: false })
  assert.equal((await redirected).redirectTo.queryParams.returnUrl, '/organization')
  assert.equal(auth.sessionStatus(), 'unauthenticated')

  const sessionError = { status: 503, message: 'Session unavailable' }
  sessionAtom.set({ ...sessionAtom.get(), data: { user, session }, error: sessionError })
  assert.equal(auth.sessionStatus(), 'error')
  assert.deepEqual(auth.sessionError(), sessionError)
  assert.equal(await firstValueFrom(auth.isLoggedIn$()), false)

  const denied = runInInjectionContext(injector, redirectUnauthorizedTo(forbidden))
  assert.equal(await firstValueFrom(denied), forbidden)

  sessionAtom.set({ ...sessionAtom.get(), data: { user, session }, error: null, isRefetching: true })
  assert.equal(auth.sessionStatus(), 'authenticated')
  assert.deepEqual(auth.user(), user)
  assert.equal(auth.isLoggedIn(), true)
  assert.equal(auth.isSessionRefetching(), true)

  const routeGuard = canActivate((actualRoute, actualState) => {
    assert.equal(actualRoute, route)
    assert.equal(actualState, state)
    return forbidden
  })
  assert.equal(routeGuard.canActivate[0](route, state), forbidden)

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
  respond('/get-session', null)
  await assert.rejects(emissions(auth.signInEmail(credentials)), /did not return the session created by this request/)

  respond('/sign-in/email', challenge)
  assert.deepEqual(await emissions(auth.signInEmail(credentials)), [challenge])
  respond('/sign-in/email', challenge)
  assert.deepEqual(await emissions(auth.signInEmail({ ...credentials, fetchOptions: { throw: true } })), [challenge])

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

  const invalidCode = { code: 'INVALID_CODE', message: 'Invalid code' }
  respond('/two-factor/verify-totp', invalidCode, { status: 400 })
  await assert.rejects(emissions(twoFactor.verifyTotp({ code: '111111' })), { code: 'INVALID_CODE', status: 400 })
  respond('/two-factor/verify-otp', invalidCode, { status: 400 })
  await assert.rejects(emissions(twoFactor.verifyOtp({ code: '111111' })), { code: 'INVALID_CODE', status: 400 })

  respond('/two-factor/verify-totp', { user, token: session.token })
  respond('/get-session', { user, session })
  assert.deepEqual(await emissions(twoFactor.verifyTotp({ code: '123456' })), [{ status: true }])

  const otherUser = { ...user, id: 'other-user', twoFactorEnabled: true }
  respond('/two-factor/verify-totp', { user: { ...user, twoFactorEnabled: false }, token: session.token })
  respond('/get-session', { user: otherUser, session: { ...session, userId: otherUser.id, token: 'other-token' } })
  await assert.rejects(
    emissions(twoFactor.verifyTotp({ code: '123456' })),
    /did not return the session created by this request/,
  )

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
  const otpRequest = { email: credentials.email, type: 'sign-in' }
  const otpAccepted = { success: true }
  respond('/email-otp/send-verification-otp', otpAccepted, { method: 'POST', body: otpRequest })
  assert.deepEqual(await emissions(emailOtp.sendVerificationOtp(otpRequest)), [otpAccepted])

  const otpCheck = { ...otpRequest, otp: emailOtpCredentials.otp }
  respond('/email-otp/check-verification-otp', otpAccepted, { method: 'POST', body: otpCheck })
  assert.deepEqual(await emissions(emailOtp.checkVerificationOtp(otpCheck)), [otpAccepted])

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

assert.equal(sessionStreamCompleted, true)
console.log('auth command contracts ok')
