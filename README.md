# ngx-better-auth

An **Angular 20+ wrapper for [Better Auth](https://github.com/better-auth/better-auth)**. Provides reactive session handling with **signals**, clean **DI provider setup** with **observables**, and modern **guards**.

![npm](https://img.shields.io/npm/v/ngx-better-auth)
![npm bundle size](https://img.shields.io/bundlephobia/minzip/ngx-better-auth)
![license](https://img.shields.io/npm/l/ngx-better-auth)
![downloads](https://img.shields.io/npm/dm/ngx-better-auth)

![angular](https://img.shields.io/badge/angular-20+-dd0031?logo=angular&logoColor=white)
![better-auth](https://img.shields.io/badge/better--auth-1.7.x-blueviolet)

---

## 🚀 Compatibility

| ngx-better-auth | Angular | Better Auth |
|-----------------|---------|-------------|
| `1.7.x`         | `>=20`  | `>=1.7.0 <1.8.0` |
| `1.6.x`         | `>=20`  | `>=1.6.10 <1.7.0` |
| `0.11.x`        | `>=20`  | `>=1.3.7`   |

---

## 📦 Installation

```bash
npm install ngx-better-auth better-auth
```

---

## ⚙️ Setup Provider
First, configure your Better Auth client in your application:

```ts
// app.config.ts
import { ApplicationConfig } from '@angular/core'
import { provideBetterAuth } from 'ngx-better-auth'
import { environment } from './environments/environment'
import { adminClient, siweClient, twoFactorClient, usernameClient } from 'better-auth/client/plugins'
import { passkeyClient } from '@better-auth/passkey/client'
import { stripeClient } from '@better-auth/stripe/client'

export const appConfig: ApplicationConfig = {
  providers: [
    provideBetterAuth({
      baseURL: environment.apiUrl, // it works also with proxy config
      basePath: '/auth',   // optional, default is '/api/auth'
        
      // Example with plugins
      plugins: [
        usernameClient(),
        twoFactorClient({
          onTwoFactorRedirect() {
              window.location.href = '/two-factor-auth'
          },
        }),
        adminClient({
          ac: accessControl,
          roles: {
            admin,
            moderator,
            user,
          },
        }),
        passkeyClient(),
        stripeClient({ subscription: true }),
        siweClient(),
      ],
    })
  ]
}
```

## 🧩 Different services

Optional plugin services can be imported from secondary entrypoints when they rely on optional peer dependencies:

```ts
import { AuthService, provideBetterAuth } from 'ngx-better-auth'

import { ApiKeyService } from 'ngx-better-auth/api-key'
import { OAuthProviderService } from 'ngx-better-auth/oauth-provider'
import { PasskeyService } from 'ngx-better-auth/passkey'
import { SsoService } from 'ngx-better-auth/sso'
import { StripeService } from 'ngx-better-auth/stripe'
```

## 🔌 Plugin compatibility

### Authentication
- ✅ Two Factor ➡️ `TwoFactorService`
- ✅ Username ➡️ `UsernameService`
- ✅ Anonymous ➡️ `AnonymousService`
- ✅ Phone Number ➡️ `PhoneNumberService`
- ✅ Magic Link ➡️ `MagicLinkService`
- ✅ Email OTP ➡️ `EmailOtpService`
- ✅ Passkey ➡️ `PasskeyService` from `ngx-better-auth/passkey`
- ✅ Generic OAuth providers ➡️ `GenericOauthService` through Better Auth's social sign-in API
- ✅ OAuth Popup ➡️ `OauthPopupService`
- ✅ One Tap ➡️ `OneTapService`
- ✅ Sign In With Ethereum (SIWE) ➡️ `SiweService`

### Authorization & Management
- ✅ Admin ➡️ `AdminService`
- ✅ Organization ➡️ `OrganizationService`

### API & Tokens

- ✅ Last Login Method ➡️ `LastLoginMethodService`
- ✅ Multi Session ➡️ `MultiSessionService`
- ✅ One Time Token ➡️ `OneTimeTokenService`
- ✅ JWT ➡️ `JwtService`
- ✅ Bearer ➡️ `BearerService`, `bearerHeaders()`, `bearerFetchOptions()`
- ✅ API Key ➡️ `ApiKeyService` from `ngx-better-auth/api-key`

### OAuth & OIDC Providers

- ✅ Device Authorization ➡️ `DeviceAuthorizationService`
- ✅ OAuth 2.1 Provider ➡️ `OAuthProviderService` from `ngx-better-auth/oauth-provider`
- ✅ SSO ➡️ `SsoService` from `ngx-better-auth/sso`

### Payments & Billing

- ✅ Stripe ➡️ `StripeService` from `ngx-better-auth/stripe`

### Security & Utilities

- ✅ Captcha ➡️ `captchaHeaders()`, `captchaFetchOptions()` for the `x-captcha-response` header
- ✅ Open API ➡️ `OpenApiService`
- ℹ️ SCIM provisioning is server-side in Better Auth 1.7 and no longer has an Angular client service

## 🔄 Real-time Session

### AuthService keeps the session in sync automatically
- `session` and `user` expose the current session and user as read-only signals.
- `sessionStatus` distinguishes `pending`, `authenticated`, `unauthenticated`, and `error`. Read `sessionError` for the error and `isSessionRefetching` to see whether a refresh is in progress.
- `isLoggedIn` gives a boolean. `sessionState$` and `isLoggedIn$()` wait for the initial session check to resolve.

### Demonstration of usage in a component
```ts
import { AuthService } from "ngx-better-auth"
import { inject } from "@angular/core"

@Component({
    // ...
})
export class MyComponent {
    readonly auth = inject(AuthService)
}
```

Read `auth.user()?.name` and `auth.sessionStatus()` in the template.

## ⚡ Signal resources for reads

GET/list-style methods keep their existing `Observable` API and also expose Angular `resource` factories for zoneless-friendly templates.

Mutations such as sign in, sign out, update, delete, revoke, invite, and verify still use `Observable` because they are command workflows.

Pass the component's `Injector` as the final argument to tie a resource to the component's lifetime. If omitted, the resource uses the service's injector. Angular cancels the in-flight request when the resource is destroyed or its parameters change.

### Available resource factories

- `SessionService.sessionsResource()`
- `AccountService.accountsResource()`
- `PasskeyService.userPasskeysResource()`
- `OrganizationService.organizationsResource()`
- `OrganizationService.fullOrganizationResource(() => params)`
- `OrganizationService.invitationResource(() => params)`
- `OrganizationService.invitationsResource(() => params)`
- `OrganizationService.userInvitationsResource()`
- `OrganizationService.activeMemberResource()`
- `AdminService.usersResource(() => params)`
- `AdminService.userSessionsResource(() => params)`
- `StripeService.listResource(() => params)`
- `MultiSessionService.deviceSessionsResource()`
- `OrganizationService.activeMemberRoleResource(() => params)`
- `OrganizationService.rolesResource(() => params)`
- `OrganizationService.teamsResource(() => params)`
- `OrganizationService.userTeamsResource()`
- `OrganizationService.teamMembersResource(() => params)`

### Simple read resource

```ts
import { Component, Injector, inject } from '@angular/core'
import { SessionService } from 'ngx-better-auth'

@Component({
    // ...
})
export class SessionsComponent {
    private readonly sessionService = inject(SessionService)

    readonly sessions = this.sessionService.sessionsResource(inject(Injector))
}
```

```html
@if (sessions.isLoading()) {
    <p>Loading sessions...</p>
} @else if (sessions.error()) {
    <p>Unable to load sessions.</p>
} @else {
    @for (session of sessions.value() ?? []; track session.token) {
        <p>{{ session.ipAddress }}</p>
    }
}
```

### Parameterized read resource

```ts
import { Component, Injector, inject, signal } from '@angular/core'
import { OrganizationService } from 'ngx-better-auth'

@Component({
    // ...
})
export class OrganizationComponent {
    private readonly organizationService = inject(OrganizationService)

    readonly organizationId = signal<string | undefined>(undefined)

    readonly organization = this.organizationService.fullOrganizationResource(() => {
        const organizationId = this.organizationId()
        return organizationId ? { organizationId, membersLimit: 20 } : undefined
    }, inject(Injector))

    selectOrganization(organizationId: string) {
        this.organizationId.set(organizationId)
    }
}
```

Returning `undefined` from the parameters function keeps the resource idle. Return `{}` when the endpoint supports loading with its default filters. Call `resource.reload()` to refresh it after a mutation.

## 🛡️ Guards
This library ships with guards to quickly set up route protection.

### Helpers
- `redirectUnauthorizedTo(['/login'])` → redirect if not logged in
- `redirectLoggedInTo(['/'])` → redirect if already logged in 
- `hasRole(['admin'], ['/unauthorized'])` → restrict access by role and redirect if not authorized
- `hasOrganizationRole(['owner', 'admin'], ['/unauthorized'])` → restrict access by active organization role
- `hasActiveOrganization(['/organization/select'])` → require an active organization member

### Usage in routes
```ts
import type { Routes } from '@angular/router'
import { redirectLoggedInTo, redirectUnauthorizedTo, hasRole, hasActiveOrganization } from 'ngx-better-auth'

export const routes: Routes = [
  {
    path: '',
    component: SomeComponent,
    canActivate: [redirectUnauthorizedTo()]
  },
  {
    path: 'admin',
    component: AdminComponent,
    canActivate: [hasRole(['admin'])]
  },
  {
    path: 'organization',
    component: OrganizationComponent,
    canActivate: [hasActiveOrganization(['/organization/select'])]
  },
  {
    path: 'organization/select',
    component: SelectOrganizationComponent,
    canActivate: [redirectUnauthorizedTo()]
  },
  {
    path: 'login',
    component: LoginComponent,
    canActivate: [redirectLoggedInTo()]
  }
]
```

For a sign-in redirect that carries the requested URL, build a `RedirectCommand` in a native guard.

```ts
import { inject } from '@angular/core'
import { RedirectCommand, Router, type CanActivateFn } from '@angular/router'
import { redirectUnauthorizedTo } from 'ngx-better-auth'

export const requireSignIn: CanActivateFn = (_route, state) => {
  const router = inject(Router)
  const login = router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } })
  return redirectUnauthorizedTo(new RedirectCommand(login, { replaceUrl: true }))()
}
```

## ✅ Validators

The username plugin provides validators that work seamlessly with both reactive and template-driven forms.

```ts
import { FormControl } from '@angular/forms'
import { inject } from '@angular/core'
import { UsernameAvailableValidator } from 'ngx-better-auth'

const usernameService = inject(UsernameService)
const initialUsername = 'thomas-orgeval'

const usernameControl = new FormControl('', {
    asyncValidators: [usernameAvailableValidator(usernameService, initialUsername)],
    updateOn: 'change'
})
```

## ⭐ Star History

[![Star History Chart](https://api.star-history.com/svg?repos=thomasorgeval/ngx-better-auth&type=Date)](https://www.star-history.com/#thomasorgeval/ngx-better-auth&Date)
