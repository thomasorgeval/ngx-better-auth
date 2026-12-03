import type { CanActivateFn } from '@angular/router'

export function canActivate(guard: CanActivateFn): {
  canActivate: [CanActivateFn]
} {
  return {
    canActivate: [guard],
  }
}
