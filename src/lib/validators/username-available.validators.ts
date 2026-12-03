import type { AsyncValidatorFn } from '@angular/forms'
import { catchError, map, of, switchMap, timer } from 'rxjs'
import { UsernameService } from '../services'

/**
 * Checks availability after a delay in milliseconds, defaulting to 500.
 * A function is evaluated for each check. A failed request leaves the form control valid.
 */
export function usernameAvailableValidator(
  usernameService: UsernameService,
  initialUsername?: string,
  debounceMs: number | (() => number) = 500,
): AsyncValidatorFn {
  return (control) => {
    const username = typeof control.value === 'string' ? control.value.trim() : ''

    if (!username || username === initialUsername) {
      return of(null)
    }

    const delay = typeof debounceMs === 'function' ? debounceMs() : debounceMs
    return timer(delay).pipe(
      switchMap(() => usernameService.isUsernameAvailable({ username })),
      map((available) => (available ? null : { usernameTaken: true })),
      catchError(() => of(null)),
    )
  }
}
