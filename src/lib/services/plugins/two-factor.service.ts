import { inject, Injectable } from '@angular/core'
import type { BetterFetchResponse } from 'better-auth/client'
import { defer, map, Observable, switchMap } from 'rxjs'
import { MainService } from '../main.service'
import { Session, User } from '../../models'

@Injectable({ providedIn: 'root' })
export class TwoFactorService {
  private readonly mainService = inject(MainService)

  twoFactor: any

  constructor() {
    const client = this.mainService.authClient as { twoFactor?: any }
    this.mainService.validatePlugin('two-factor')
    this.twoFactor = client.twoFactor
  }

  enable(data: {
    password: string
    issuer?: string
    method?: 'otp' | 'totp'
  }): Observable<{ method: 'otp' } | { method: 'totp'; totpURI: string; backupCodes: string[] }> {
    return defer(() => this.twoFactor.enable(data)).pipe(
      map((data) =>
        this.mainService.mapData<{ method: 'otp' } | { method: 'totp'; totpURI: string; backupCodes: string[] }>(
          data as any,
        ),
      ),
    )
  }

  disable(data: { password: string }): Observable<{ status: boolean }> {
    return defer(() => this.twoFactor.disable(data)).pipe(
      map((data) => this.mainService.mapData<{ status: boolean }>(data as any)),
    )
  }

  getTotpUri(data: { password: string }): Observable<{ totpURI: string }> {
    return defer(() => this.twoFactor.getTotpUri(data)).pipe(
      map((data) => this.mainService.mapData<{ totpURI: string }>(data as any)),
    )
  }

  verifyTotp(data: { code: string; trustDevice?: boolean }): Observable<{ status: boolean }> {
    return this.verifySecondFactor(() => this.twoFactor.verifyTotp(data))
  }

  sendOtp(): Observable<{ status: boolean }> {
    return defer(() => this.twoFactor.sendOtp()).pipe(
      map((data) => this.mainService.mapData<{ status: boolean }>(data as any)),
    )
  }

  verifyOtp(data: { code: string; trustDevice?: boolean }): Observable<{ status: boolean }> {
    return this.verifySecondFactor(() => this.twoFactor.verifyOtp(data))
  }

  generateBackupCodes(data: { password: string }): Observable<{ status: boolean; backupCodes: string[] }> {
    return defer(() => this.twoFactor.generateBackupCodes(data)).pipe(
      map((data) => this.mainService.mapData<{ status: boolean; backupCodes: string[] }>(data as any)),
    )
  }

  verifyBackupCode(data: { code: string; disableSession?: boolean; trustDevice?: boolean }): Observable<{
    user: User
    session: Session
  }> {
    return defer(() => this.twoFactor.verifyBackupCode(data)).pipe(
      map((data) =>
        this.mainService.mapData<{
          user: User
          session: Session
        }>(data as any),
      ),
    )
  }

  private verifySecondFactor(loader: () => Promise<BetterFetchResponse<{ token: string }>>) {
    return this.mainService.read(loader).pipe(
      switchMap((result) => this.mainService.withSession(result)),
      map(() => ({ status: true })),
    )
  }
}
