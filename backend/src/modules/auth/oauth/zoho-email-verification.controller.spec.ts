import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { generateKeyPairSync } from 'crypto';
import type { Request, Response } from 'express';
import type { EmailVerificationService } from '../email-verification.service';
import { ZohoEmailVerificationController } from './zoho-email-verification.controller';

describe('Zoho staff email verification', () => {
  const issuer = 'https://accounts.zoho.in';
  const clientId = 'test-client';
  const frontend = 'https://erp.example.com';
  const jwt = new JwtService({ secret: 'unrelated-state-secret' });
  const { publicKey, privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  const key = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key' };
  const verifyZohoAddress = jest.fn().mockResolvedValue(true);
  const loginWithVerifiedZohoEmail = jest
    .fn()
    .mockResolvedValue({ token: 'session' });
  const controller = new ZohoEmailVerificationController(
    new ConfigService({
      FRONTEND_URL: frontend,
      ZOHO_EMAIL_ACCOUNTS_URL: issuer,
      ZOHO_EMAIL_CLIENT_ID: clientId,
      ZOHO_EMAIL_CLIENT_SECRET: 'test-secret',
      ZOHO_EMAIL_REDIRECT_URI:
        'https://api.example.com/api/v1/auth/zoho-email/callback',
    }),
    jwt,
    { verifyZohoAddress } as unknown as EmailVerificationService,
    { loginWithVerifiedZohoEmail } as any,
  );

  function begin(intent?: string, target = controller) {
    const response = {
      set: jest.fn(),
      cookie: jest.fn(),
      redirect: jest.fn(),
      clearCookie: jest.fn(),
    };
    target.start(response as unknown as Response, intent);
    const authorization = new URL(response.redirect.mock.calls[0][1]);
    const [cookie, verifier] = response.cookie.mock.calls[0];
    const request = { headers: { cookie: `${cookie}=${verifier}` } } as Request;
    response.redirect.mockClear();
    return {
      request,
      response,
      authorization,
      state: authorization.searchParams.get('state'),
    };
  }

  it.each([
    ['production', 'https://erp-api.rippotaiarchitecture.com'],
    ['development', 'http://localhost:5000'],
  ])('resolves a local Zoho login callback in %s', (environment, origin) => {
    const path = '/api/v1/auth/zoho-email/callback';
    const target = new ZohoEmailVerificationController(
      new ConfigService({
        NODE_ENV: environment,
        ZOHO_EMAIL_CLIENT_ID: clientId,
        ZOHO_EMAIL_CLIENT_SECRET: 'test-secret',
        ZOHO_EMAIL_REDIRECT_URI: `http://localhost:5000${path}`,
      }),
      jwt,
      { verifyZohoAddress } as unknown as EmailVerificationService,
      { loginWithVerifiedZohoEmail } as any,
    );
    const { authorization, response } = begin('login', target);
    expect(authorization.searchParams.get('redirect_uri')).toBe(origin + path);
    expect(response.cookie.mock.calls[0][2].secure).toBe(environment === 'production');
  });

  it('hands the session only to the configured frontend and clears the cookie', () => {
    const response = { set: jest.fn(), clearCookie: jest.fn() };
    const exchange = (origin: string) =>
      controller.session(
        { headers: { origin, cookie: 'inos_zoho_session=abc.def.ghi' } } as Request,
        response as unknown as Response,
      );
    expect(() => exchange('https://other.example.com')).toThrow();
    expect(response.clearCookie).not.toHaveBeenCalled();
    expect(exchange(frontend)).toEqual({ token: 'abc.def.ghi' });
    expect(response.clearCookie).toHaveBeenCalledWith(
      'inos_zoho_session',
      expect.objectContaining({ path: '/api/v1/auth/zoho-email/session' }),
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
    verifyZohoAddress.mockClear();
    loginWithVerifiedZohoEmail.mockClear();
  });

  it.each([
    [true, clientId, 'verified', undefined],
    [true, clientId, 'success', 'login'],
    [true, clientId, 'denied', 'login'],
    [false, clientId, 'failed', 'login'],
    [false, clientId, 'failed', undefined],
    [true, 'different-client', 'failed', undefined],
  ])(
    'checks the signed Zoho email and audience (%s, %s)',
    async (verified, audience, result, intent) => {
      if (result === 'denied') verifyZohoAddress.mockResolvedValueOnce(false);
      const token = jwt.sign(
        { email: 'staff@example.com', email_verified: verified },
        {
          secret: privateKey.export({ type: 'pkcs8', format: 'pem' }),
          algorithm: 'RS256',
          keyid: key.kid,
          issuer,
          audience,
          expiresIn: 60,
        },
      );
      jest
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(globalThis.Response.json({ id_token: token }))
        .mockResolvedValueOnce(globalThis.Response.json({ keys: [key] }));

      const { request, response, state } = begin(intent);
      await controller.callback(
        request,
        response as unknown as Response,
        state,
        'code',
        undefined,
      );

      expect(response.redirect).toHaveBeenCalledWith(
        303,
        `${frontend}/${intent || 'verify-email'}?zoho=${result}`,
      );
      if (result === 'success') {
        expect(response.cookie).toHaveBeenCalledWith(
          'inos_zoho_session',
          'session',
          expect.objectContaining({ httpOnly: true }),
        );
        expect(loginWithVerifiedZohoEmail).toHaveBeenCalledWith(
          'staff@example.com',
        );
      } else if (result === 'denied') {
        expect(verifyZohoAddress).toHaveBeenCalledWith('staff@example.com');
        expect(loginWithVerifiedZohoEmail).not.toHaveBeenCalled();
        expect(response.cookie).not.toHaveBeenCalledWith(
          'inos_zoho_session',
          expect.anything(),
          expect.anything(),
        );
      } else if (result === 'verified')
        expect(verifyZohoAddress).toHaveBeenCalledWith('staff@example.com');
      else expect(verifyZohoAddress).not.toHaveBeenCalled();
    },
  );

  it('rejects a callback without matching browser state before exchanging the code', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch');
    const { request, response } = begin();
    await controller.callback(
      request,
      response as unknown as Response,
      'wrong-state',
      'code',
      undefined,
    );
    expect(fetch).not.toHaveBeenCalled();
    expect(response.redirect).toHaveBeenCalledWith(
      303,
      `${frontend}/verify-email?zoho=failed`,
    );
  });
});
