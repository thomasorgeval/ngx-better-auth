import { inject, Injectable, type Injector, type ResourceRef } from '@angular/core'
import { defer, map, Observable } from 'rxjs'
import { MainService } from './main.service'
import { Session } from '../models'

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly mainService = inject(MainService)

  private readonly client = this.mainService.authClient

  listSessions(): Observable<Session[]> {
    return this.mainService.read<Session[]>(() => this.client.listSessions())
  }

  sessionsResource(injector?: Injector): ResourceRef<Session[] | undefined> {
    return this.mainService.readResource<Session[]>(
      (signal) => this.client.listSessions({ fetchOptions: { signal } }),
      injector,
    )
  }

  updateSession(data: Record<string, any>): Observable<{ session: Session }> {
    return defer(() => this.client.updateSession(data)).pipe(
      map((data) => this.mainService.mapData<{ session: Session }>(data as any)),
    )
  }

  revokeSession(data: { token: string }): Observable<{ success: boolean }> {
    return defer(() => this.client.revokeSession(data)).pipe(
      map((data) => this.mainService.mapData<{ success: boolean }>(data as any)),
    )
  }

  revokeOtherSessions(): Observable<{ success: boolean }> {
    return defer(() => this.client.revokeOtherSessions()).pipe(
      map((data) => this.mainService.mapData<{ success: boolean }>(data as any)),
    )
  }

  revokeAllSessions(): Observable<{ success: boolean }> {
    return defer(() => this.client.revokeSessions()).pipe(
      map((data) => this.mainService.mapData<{ success: boolean }>(data as any)),
    )
  }
}
