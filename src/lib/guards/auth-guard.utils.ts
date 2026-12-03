import { inject, Injector, runInInjectionContext } from '@angular/core'
import {
  Router,
  type ActivatedRouteSnapshot,
  type GuardResult,
  type RedirectCommand,
  type RouterStateSnapshot,
  type UrlTree,
} from '@angular/router'
import { catchError, map, of, type Observable } from 'rxjs'
import { AuthService } from '../services'
import { OrganizationService } from '../services/plugins/organization.service'

type GuardRedirect = string[] | UrlTree | RedirectCommand
type GuardRedirectFactory = (route: ActivatedRouteSnapshot, state: RouterStateSnapshot) => GuardRedirect
type RouteAuthGuard = (route: ActivatedRouteSnapshot, state: RouterStateSnapshot) => Observable<GuardResult>

const normalizeRoles = (role: unknown): string[] => {
  if (Array.isArray(role)) {
    return role.map((value) => String(value).trim()).filter((value) => value.length > 0)
  }

  if (typeof role === 'string') {
    return role
      .split(',')
      .map((value) => value.trim())
      .filter((value) => value.length > 0)
  }

  return []
}

const redirectResult = (router: Router, redirectTo: GuardRedirect): UrlTree | RedirectCommand => {
  if (Array.isArray(redirectTo)) {
    return router.createUrlTree(redirectTo)
  }

  return redirectTo
}

/**
 * Redirects unauthorized users using a static destination or a factory that receives the requested route.
 */
export function redirectUnauthorizedTo(redirectTo?: GuardRedirect): () => Observable<GuardResult>
export function redirectUnauthorizedTo(redirectTo: GuardRedirect | GuardRedirectFactory): RouteAuthGuard
export function redirectUnauthorizedTo(redirectTo: GuardRedirect | GuardRedirectFactory = ['/login']): RouteAuthGuard {
  return (route, state) => {
    const auth = inject(AuthService)
    const router = inject(Router)
    const injector = inject(Injector)
    return auth.isLoggedIn$().pipe(
      map((isLoggedIn) => {
        if (isLoggedIn) {
          return true
        }
        const destination =
          typeof redirectTo === 'function'
            ? runInInjectionContext(injector, () => redirectTo(route, state))
            : redirectTo
        return redirectResult(router, destination)
      }),
    )
  }
}

/**
 * Redirects logged-in users to the specified route.
 */
export function redirectLoggedInTo(redirectTo: GuardRedirect = ['/']): () => Observable<GuardResult> {
  return () => {
    const auth = inject(AuthService)
    const router = inject(Router)
    return auth.isLoggedIn$().pipe(map((isLoggedIn) => (isLoggedIn ? redirectResult(router, redirectTo) : true)))
  }
}

/**
 * Allows access only to users with at least one of the specified roles.
 * Redirects unauthorized users to the specified route.
 */
export function hasRole(
  requiredRoles: string[],
  redirectTo: GuardRedirect = ['/unauthorized'],
): () => Observable<GuardResult> {
  return () => {
    const auth = inject(AuthService)
    const router = inject(Router)

    return auth.sessionState$.pipe(
      map((session) => {
        if (!session || !session.user) {
          return redirectResult(router, redirectTo)
        }

        const roles = normalizeRoles((session.user as { role?: unknown }).role)
        if (roles.some((role) => requiredRoles.includes(role))) {
          return true
        }

        return redirectResult(router, redirectTo)
      }),
    )
  }
}

/**
 * Allows access only when an active organization member exists.
 * Redirects users without an active organization to the specified route.
 */
export function hasActiveOrganization(redirectTo: GuardRedirect = ['/unauthorized']): () => Observable<GuardResult> {
  return () => {
    const organization = inject(OrganizationService)
    const router = inject(Router)

    return organization.getActiveMember().pipe(
      map((member) => (member ? true : redirectResult(router, redirectTo))),
      catchError(() => of(redirectResult(router, redirectTo))),
    )
  }
}

/**
 * Allows access only to active organization members with at least one of the specified roles.
 * Redirects users without an active organization, active member, or matching role.
 */
export function hasOrganizationRole(
  requiredRoles: string[],
  redirectTo: GuardRedirect = ['/unauthorized'],
): () => Observable<GuardResult> {
  return () => {
    const organization = inject(OrganizationService)
    const router = inject(Router)

    return organization.getActiveMember().pipe(
      map((member) => {
        if (!member) {
          return redirectResult(router, redirectTo)
        }

        const roles = normalizeRoles((member as { role?: unknown }).role)
        if (roles.some((role) => requiredRoles.includes(role))) {
          return true
        }

        return redirectResult(router, redirectTo)
      }),
      catchError(() => of(redirectResult(router, redirectTo))),
    )
  }
}
