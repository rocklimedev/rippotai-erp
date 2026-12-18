import {
  Controller,
  Get,
  Post,
  UnauthorizedException,
  Query,
  Req,
  Res,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  createHash,
  createPublicKey,
  randomBytes,
  timingSafeEqual,
} from 'crypto';
import type { Request, Response } from 'express';
import { Public } from '@/common/decorator/public.decorator';
import { RequirePermission } from '@/common/decorator/require-permission.decorator';
import { AuthThrottle } from '@/common/security/auth-throttle.decorator';
import { AuthService } from '../auth.service';
import { EmailVerificationService } from '../email-verification.service';

const CALLBACK_PATH = '/api/v1/auth/zoho-email/callback';
const COOKIE = 'inos_zoho_email';
const opaque = /^[A-Za-z0-9_-]{43}$/;
const digest = (value: string) =>
  createHash('sha256').update(value).digest('base64url');

type ZohoKey = {
  kty: string;
  n?: string;
  e?: string;
  kid?: string;
  alg?: string;
  use?: string;
};

@Controller('auth/zoho-email')
export class ZohoEmailVerificationController {
  constructor(
    private readonly config: ConfigService,
    private readonly jwt: JwtService,
    private readonly emailVerification: EmailVerificationService,
    private readonly auth: AuthService,
  ) {}

  private settings() {
    const clientId = this.config.get<string>('ZOHO_EMAIL_CLIENT_ID')?.trim();
    const clientSecret = this.config
      .get<string>('ZOHO_EMAIL_CLIENT_SECRET')
      ?.trim();
    const configuredRedirect = this.config
      .get<string>('ZOHO_EMAIL_REDIRECT_URI')
      ?.trim();
    const production = this.config.get<string>('NODE_ENV') === 'production';
    const redirectUri =
      production &&
      (!configuredRedirect ||
        ['localhost', '127.0.0.1', '[::1]'].includes(
          new URL(configuredRedirect).hostname,
        ))
        ? `https://erp-api.rippotaiarchitecture.com${CALLBACK_PATH}`
        : configuredRedirect;
    const issuer =
      this.config.get<string>('ZOHO_EMAIL_ACCOUNTS_URL')?.trim() ||
      'https://accounts.zoho.com';
    if (!clientId || !clientSecret || !redirectUri) return;

    const callback = new URL(redirectUri);
    const secure = callback.protocol === 'https:';
    const loopback =
      callback.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(callback.hostname);
    if (
      (!secure && !loopback) ||
      callback.pathname !== CALLBACK_PATH ||
      callback.search ||
      callback.hash ||
      callback.username ||
      callback.password ||
      !/^https:\/\/accounts\.zoho\.(com|in|eu|com\.au|jp|ca|sa|com\.cn)$/.test(
        issuer,
      )
    ) {
      throw new ServiceUnavailableException(
        'Invalid Zoho email verification configuration',
      );
    }
    return { clientId, clientSecret, redirectUri, issuer, secure };
  }

  private loginFrontend() {
    const configured = this.config.getOrThrow<string>('FRONTEND_URL');
    const settings = this.settings();
    // A loopback callback sets a local cookie, inaccessible to a hosted SPA.
    if (
      settings &&
      !settings.secure &&
      new URL(configured).hostname !== new URL(settings.redirectUri).hostname
    ) {
      const local = new URL(settings.redirectUri);
      local.port = '5173';
      return local.origin;
    }
    return configured.replace(/\/$/, '');
  }

  private result(response: Response, status: string, login = false) {
    const frontend = login
      ? this.loginFrontend()
      : this.config.getOrThrow<string>('FRONTEND_URL').replace(/\/$/, '');
    response.redirect(
      303,
      `${frontend}/${login ? 'login' : 'verify-email'}?zoho=${status}`,
    );
  }

  @RequirePermission('auth:verify-email')
  @Public()
  @AuthThrottle()
  @Get('start')
  start(@Res() response: Response, @Query('intent') intent?: string) {
    const login = intent === 'login';
    response.set({
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    });
    const settings = this.settings();
    if (!settings) return this.result(response, 'unavailable', login);

    const verifier = randomBytes(32).toString('base64url');
    const state = digest(`zoho-${login ? 'login' : 'email'}:${verifier}`);
    response.cookie(COOKIE, login ? `login.${verifier}` : verifier, {
      httpOnly: true,
      sameSite: 'lax',
      secure: settings.secure,
      path: CALLBACK_PATH,
      maxAge: 10 * 60 * 1000,
    });
    const authorization = new URL('/oauth/v2/auth', settings.issuer);
    authorization.search = new URLSearchParams({
      client_id: settings.clientId,
      redirect_uri: settings.redirectUri,
      scope: 'email',
      response_type: 'code',
      state,
      code_challenge: digest(verifier),
      code_challenge_method: 'S256',
    }).toString();
    response.redirect(303, authorization.toString());
  }

  @RequirePermission('auth:verify-email')
  @Public()
  @AuthThrottle()
  @Get('callback')
  async callback(
    @Req() request: Request,
    @Res() response: Response,
    @Query('state') state: unknown,
    @Query('code') code: unknown,
    @Query('error') error: unknown,
  ) {
    response.set({
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    });
    const settings = this.settings();
    if (!settings) return this.result(response, 'unavailable');
    const cookie = request.headers.cookie?.match(
      /(?:^|;\s*)inos_zoho_email=(login\.)?([A-Za-z0-9_-]{43})(?=;|$)/,
    );
    const login = Boolean(cookie?.[1]);
    const verifier = cookie?.[2];
    if (
      !verifier ||
      typeof state !== 'string' ||
      !opaque.test(state) ||
      !timingSafeEqual(
        Buffer.from(state),
        Buffer.from(digest(`zoho-${login ? 'login' : 'email'}:${verifier}`)),
      )
    ) {
      return this.result(response, 'failed', login);
    }
    response.clearCookie(COOKIE, {
      httpOnly: true,
      sameSite: 'lax',
      secure: settings.secure,
      path: CALLBACK_PATH,
    });
    if (
      error !== undefined ||
      typeof code !== 'string' ||
      !code ||
      code.length > 2048
    ) {
      return this.result(response, 'failed', login);
    }
    try {
      const token = await fetch(`${settings.issuer}/oauth/v2/token`, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: settings.clientId,
          client_secret: settings.clientSecret,
          redirect_uri: settings.redirectUri,
          code_verifier: verifier,
          code,
        }),
      });
      if (!token.ok) return this.result(response, 'failed', login);
      const { id_token: idToken } = (await token.json()) as {
        id_token?: unknown;
      };
      if (typeof idToken !== 'string')
        return this.result(response, 'failed', login);

      const email = await this.verifiedAddress(
        idToken,
        settings.issuer,
        settings.clientId,
      );
      const verified =
        email && (await this.emailVerification.verifyZohoAddress(email));
      if (login) {
        if (!email) return this.result(response, 'failed', true);
        if (!verified) return this.result(response, 'denied', true);
        const session = await this.auth.loginWithVerifiedZohoEmail(email);
        if (!session) return this.result(response, 'denied', true);
        const { token } = session;
        response.cookie('inos_zoho_session', token, {
          httpOnly: true,
          secure: settings.secure,
          sameSite: 'lax',
          path: '/api/v1/auth/zoho-email/session',
          maxAge: 60000,
        });
        return this.result(response, 'success', true);
      }
      return this.result(response, verified ? 'verified' : 'failed');
    } catch {
      return this.result(response, 'failed', login);
    }
  }

  @RequirePermission('auth:login')
  @Public()
  @AuthThrottle()
  @Post('session')
  session(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const origin = new URL(this.loginFrontend()).origin;
    const token = request.headers.cookie?.match(
      /(?:^|;\s*)inos_zoho_session=([\w.-]+)(?=;|$)/,
    )?.[1];
    if (!token || request.headers.origin !== origin) {
      throw new UnauthorizedException();
    }
    response.set('Cache-Control', 'no-store');
    response.clearCookie('inos_zoho_session', {
      path: '/api/v1/auth/zoho-email/session',
      secure: this.settings()?.secure,
      httpOnly: true,
      sameSite: 'lax',
    });
    return { token };
  }

  private async verifiedAddress(
    token: string,
    issuer: string,
    clientId: string,
  ) {
    const [encodedHeader] = token.split('.');
    const {
      alg,
      kid,
      key_id: legacyKeyId,
    } = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString());
    const keyId = kid ?? legacyKeyId;
    if (
      (alg !== 'RS256' && alg !== 'RS384') ||
      typeof keyId !== 'string' ||
      !keyId
    )
      return;

    const jwks = await fetch(`${issuer}/oauth/v2/keys`, {
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (!jwks.ok) return;
    const { keys } = (await jwks.json()) as { keys: ZohoKey[] };
    const key = keys.find(
      (entry) =>
        entry.kid === keyId &&
        entry.kty === 'RSA' &&
        (!entry.use || entry.use === 'sig') &&
        (!entry.alg || entry.alg === alg),
    );
    if (!key) return;
    const claims = this.jwt.verify(token, {
      // An explicit key overrides the AuthModule's default state-signing secret.
      secret: createPublicKey({ key, format: 'jwk' }).export({
        type: 'spki',
        format: 'pem',
      }),
      algorithms: [alg],
      // Zoho documents both a bare Accounts hostname and a URL issuer.
      issuer: [issuer, new URL(issuer).hostname],
      audience: clientId,
    });
    if (
      typeof claims.exp !== 'number' ||
      !Number.isFinite(claims.exp) ||
      (Array.isArray(claims.aud) &&
        claims.aud.length > 1 &&
        claims.azp !== clientId) ||
      (claims.azp !== undefined && claims.azp !== clientId) ||
      claims.email_verified !== true ||
      typeof claims.email !== 'string' ||
      !claims.email.trim()
    )
      return;
    return claims.email;
  }
}
