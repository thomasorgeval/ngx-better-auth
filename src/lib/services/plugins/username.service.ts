import { inject, Injectable } from '@angular/core'
import { map, Observable } from 'rxjs'
import { MainService, type PasswordSignInResult } from '../main.service'
import { AuthService } from '../auth.service'
import { isEmail } from '../../utils/email.util'
import { HttpClient } from '@angular/common/http'

export type SignInUsernameResult = PasswordSignInResult

@Injectable({ providedIn: 'root' })
export class UsernameService {
  private readonly http = inject(HttpClient)

  private readonly mainService = inject(MainService)
  private readonly authService = inject(AuthService)

  username: any = this.mainService.authClient

  /** Signs in with an email address or a username. Username sign-in requires the Username plugin. */
  signIn(data: { login: string; password: string; rememberMe?: boolean }): Observable<SignInUsernameResult> {
    if (isEmail(data.login)) {
      return this.authService.signInEmail({ email: data.login, password: data.password, rememberMe: data.rememberMe })
    }
    return this.signInUsername({ username: data.login, password: data.password, rememberMe: data.rememberMe })
  }

  /** Returns the authenticated session or the two-factor challenge to complete. */
  signInUsername(data: { username: string; password: string; rememberMe?: boolean }): Observable<SignInUsernameResult> {
    return this.mainService.signInWithPassword(() => this.username.signIn.username(data))
  }

  isUsernameAvailable(data: { username: string }): Observable<boolean> {
    return this.http
      .post<{ available: boolean }>(`${this.mainService.url}/is-username-available`, data)
      .pipe(map((res) => res.available))
  }
}
