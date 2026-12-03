import { inject, Injectable } from '@angular/core'
import { defer, map, Observable, switchMap } from 'rxjs'
import { validatePlugin } from '../../utils/validate-plugin'
import { MainService } from '../main.service'
import { Session, User } from '../../models'
import { BetterAuthFetchOptions } from './captcha.service'

type EmailOtpType = 'sign-in' | 'change-email' | 'email-verification' | 'forget-password'

export type SignInEmailOtpResult = { token: string; user: User; session: Session }

@Injectable({ providedIn: 'root' })
export class EmailOtpService {
  private readonly mainService = inject(MainService)

  emailOtp: any

  constructor() {
    const client = this.mainService.authClient as { emailOtp?: any }
    validatePlugin(client, 'emailOtp')
    this.emailOtp = client.emailOtp
  }

  /** Signs in with an email code and returns the authenticated session. */
  signInEmailOtp(data: {
    email: string
    otp: string
    name?: string
    image?: string
    [key: string]: any
  }): Observable<SignInEmailOtpResult> {
    return this.mainService
      .read<{ token: string; user: User }>(() => this.mainService.authClient.signIn.emailOtp(data))
      .pipe(switchMap((result) => this.mainService.withSession(result)))
  }

  sendVerificationOtp(data: {
    email: string
    type: EmailOtpType
    fetchOptions?: BetterAuthFetchOptions
  }): Observable<{ success: boolean }> {
    return defer(() => this.emailOtp.sendVerificationOtp(data)).pipe(
      map((data) => this.mainService.mapData<{ success: boolean }>(data as any)),
    )
  }

  /**
   * @deprecated Use {@link EmailOtpService.sendVerificationOtp} to send a code,
   * or {@link EmailOtpService.requestEmailChange} to start an email address change.
   * For server-side generation, use `auth.api.createVerificationOTP`.
   */
  createVerificationOtp(data: { email: string; type: EmailOtpType }): Observable<string> {
    return defer(() => this.emailOtp.createVerificationOtp(data)).pipe(
      map((data) => this.mainService.mapData<string>(data as any)),
    )
  }

  /**
   * @deprecated Pass the user's code to {@link EmailOtpService.signInEmailOtp} for sign-in,
   * {@link EmailOtpService.verifyEmail} to verify their address, or
   * {@link EmailOtpService.checkVerificationOtp} to check the code.
   * For server-side retrieval, use `auth.api.getVerificationOTP`.
   */
  getVerificationOtp(data: { email: string; type: EmailOtpType }): Observable<{ otp: string | null }> {
    return defer(() => this.emailOtp.getVerificationOtp({ query: data })).pipe(
      map((data) => this.mainService.mapData<{ otp: string | null }>(data as any)),
    )
  }

  checkVerificationOtp(data: { email: string; type: EmailOtpType; otp: string }): Observable<{ success: boolean }> {
    return defer(() => this.emailOtp.checkVerificationOtp(data)).pipe(
      map((data) => this.mainService.mapData<{ success: boolean }>(data as any)),
    )
  }

  verifyEmail(data: { email: string; otp: string }): Observable<{ status: boolean; token: string | null; user: User }> {
    return defer(() => this.emailOtp.verifyEmail(data)).pipe(
      map((data) => this.mainService.mapData<{ status: boolean; token: string | null; user: User }>(data as any)),
    )
  }

  requestPasswordReset(data: { email: string; fetchOptions?: BetterAuthFetchOptions }): Observable<{ success: boolean }> {
    return defer(() => this.emailOtp.requestPasswordReset(data)).pipe(
      map((data) => this.mainService.mapData<{ success: boolean }>(data as any)),
    )
  }

  forgetPassword(data: { email: string; fetchOptions?: BetterAuthFetchOptions }): Observable<{ success: boolean }> {
    return defer(() => (this.mainService.authClient.forgetPassword as any).emailOtp(data)).pipe(
      map((data) => this.mainService.mapData<{ success: boolean }>(data as any)),
    )
  }

  resetPassword(data: { email: string; otp: string; password: string }): Observable<{ success: boolean }> {
    return defer(() => this.emailOtp.resetPassword(data)).pipe(
      map((data) => this.mainService.mapData<{ success: boolean }>(data as any)),
    )
  }

  requestEmailChange(data: { newEmail: string; otp?: string }): Observable<{ success: boolean }> {
    return defer(() => this.emailOtp.requestEmailChange(data)).pipe(
      map((data) => this.mainService.mapData<{ success: boolean }>(data as any)),
    )
  }

  changeEmail(data: { newEmail: string; otp: string }): Observable<{ success: boolean }> {
    return defer(() => this.emailOtp.changeEmail(data)).pipe(
      map((data) => this.mainService.mapData<{ success: boolean }>(data as any)),
    )
  }
}
