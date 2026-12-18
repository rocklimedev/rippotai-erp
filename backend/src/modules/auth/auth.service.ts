import { QueryTypes } from 'sequelize';
import type {
  ShortcutVisitDto,
  ShortcutsDto,
  ShortcutProjectDto,
} from './dto/shortcuts.dto';
import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import * as bcrypt from 'bcrypt';
import * as jwt from 'jsonwebtoken';
import { randomUUID, createHash } from 'crypto';

import { User } from '../users/models/user.model';
import { Role } from '@/modules/rbac/models/role.model';
import { AuthTokensService } from './auth-tokens.service';
import { PasswordResetToken } from './models/password-reset-token.model';
import { AuthTokenType } from '@/common/enums';
import { RolePermissionsCache } from '../rbac/role-permissions-cache';
import { hasVerifiedEmail } from './verified-email';
import { assertNewPassword } from '@/common/security/password-policy';
import { ACCESS_TOKEN_SECONDS, assertSessionLifetime } from './session-policy';
import { LoginProtectionService } from '@/common/security/login-protection.service';

// Precomputed at cost 10, matching account password creation. Unknown emails
// must still perform bcrypt work before returning the same credentials error.
const DUMMY_PASSWORD_HASH =
  '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

type ShortcutHistory = Partial<
  Record<
    'page' | 'previous' | 'drawing' | 'document',
    { to: string; label: string }
  >
>;
function parseHistory(
  value?: ShortcutHistory | string | null,
): ShortcutHistory {
  return typeof value === 'string' ? JSON.parse(value) : (value ?? {});
}

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User)
    private readonly userModel: typeof User,

    @InjectModel(PasswordResetToken)
    private readonly passwordResetModel: typeof PasswordResetToken,

    private readonly authTokensService: AuthTokensService,
    private readonly loginProtection: LoginProtectionService,
    private readonly permissionCache: RolePermissionsCache = new RolePermissionsCache(),
  ) {}

  async login(email: string, password: string) {
    await this.loginProtection.assertAllowed(email);
    const user = await this.loginUser(email);
    const valid = await bcrypt.compare(
      password,
      user?.password_hash ?? DUMMY_PASSWORD_HASH,
    );
    if (!user || !valid) {
      await this.loginProtection.recordFailure(email);
      throw new UnauthorizedException('Invalid credentials');
    }
    return this.createSession(user, email);
  }

  async loginWithVerifiedZohoEmail(email: string) {
    const user = await this.loginUser(email);
    if (
      !user ||
      user.is_active !== true ||
      user.email.toLowerCase() !== email.trim().toLowerCase() ||
      !hasVerifiedEmail(user)
    ) {
      return null;
    }
    return this.createSession(user, email);
  }

  private loginUser(email: string) {
    return this.userModel.scope('withPassword').findOne({
      where: { email: email.trim().toLowerCase() },
      attributes: [
        'id',
        'name',
        'email',
        'password_hash',
        'last_login_at',
        'role_id',
        'phone',
        'job_title',
        'avatar_url',
        'is_active',
        'email_verified_at',
        'email_verified_address',
      ],
      include: [
        {
          model: Role,
          as: 'role',
          attributes: ['id', 'name'],
        },
      ],
    });
  }

  private async createSession(user: User, email: string) {
    if (user.is_active !== true) {
      throw new UnauthorizedException('Account is disabled.');
    }
    if (!hasVerifiedEmail(user)) {
      throw new ForbiddenException({
        code: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Verify your email before signing in.',
      });
    }

    const rawToken = randomUUID();
    await this.loginProtection.recordSuccess(email);

    const tokenHash = createHash('sha256').update(rawToken).digest('hex');

    const expiresAt = new Date(Date.now() + ACCESS_TOKEN_SECONDS * 1000);

    await this.authTokensService.create({
      user_id: user.id,
      token_hash: tokenHash,
      type: AuthTokenType.REFRESH,
      expires_at: expiresAt,
      last_used_at: new Date(),
    });

    await user.update({
      last_login_at: new Date(),
    });

    const token = jwt.sign(
      {
        sub: user.id,
        email: user.email,
        role: user.role?.name,
        role_id: user.role_id,
        type: 'access',
      },
      process.env.JWT_SECRET!,
      {
        expiresIn: ACCESS_TOKEN_SECONDS,
        jwtid: rawToken,
      },
    );

    return {
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role?.name,
        role_id: user.role_id,
        phone: user.phone,
        job_title: user.job_title,
        avatar_url: user.avatar_url,
      },
    };
  }

  async getCurrentUserFromPayload(payload: any) {
    const tokenHash = createHash('sha256').update(payload.jti).digest('hex');

    const { authToken, permissions } = await this.sessionWithPermissions(
      tokenHash,
      payload.role_id,
    );

    if (!authToken) {
      throw new UnauthorizedException('Token not found in database');
    }

    if (authToken.revoked_at) {
      throw new UnauthorizedException('Token has been revoked');
    }

    assertSessionLifetime(payload, authToken);

    if (new Date(authToken.expires_at) < new Date()) {
      throw new UnauthorizedException('Token expired');
    }

    const emailVerified = !!authToken.user && hasVerifiedEmail(authToken.user);
    if (
      !authToken.user ||
      authToken.user.is_active !== true ||
      !emailVerified
    ) {
      throw new UnauthorizedException(
        'Active account with verified email required.',
      );
    }

    await this.authTokensService.touchLastUsed(
      authToken.id,
      authToken.last_used_at,
    );

    return {
      id: authToken.user?.id,
      name: authToken.user?.name,
      email: authToken.user?.email,
      email_verified: emailVerified,
      role: authToken.user?.role?.name,
      role_id: authToken.user?.role_id,
      roleId: authToken.user?.role_id ?? null,
      roleName: authToken.user?.role?.name ?? null,
      frontend_route_restrictions:
        authToken.user?.role?.frontend_route_restrictions ?? [],
      document_type_access: authToken.user?.role?.document_type_access ?? {},
      is_active: authToken.user?.is_active,
      permissions,
      phone: authToken.user?.phone,
      job_title: authToken.user?.job_title,
      avatar_url: authToken.user?.avatar_url,
    };
  }

  private async sessionWithPermissions(hash: string, roleHint?: string) {
    // JWT role_id is only a query-planning hint. The joined database role is authoritative.
    for (let attempt = 0; attempt < 3; attempt++) {
      const generation = this.permissionCache.generation;
      const cached = this.permissionCache.get(roleHint);
      const authToken = await this.authTokensService.findByHash(
        hash,
        cached === undefined,
      );
      if (!authToken) return { authToken, permissions: [] };
      if (generation !== this.permissionCache.generation) continue;
      const roleId = authToken.user?.role_id;
      if (cached !== undefined && roleId !== roleHint) {
        roleHint = roleId ?? undefined;
        continue;
      }
      const permissions =
        cached ??
        (authToken.user?.role?.rolePermissions ?? [])
          .filter((grant) => grant.permission)
          .map(
            (grant) =>
              `${grant.permission.resource}:${grant.permission.action}`,
          );
      if (roleId && cached === undefined)
        this.permissionCache.set(roleId, permissions, generation);
      return { authToken, permissions };
    }
    throw new UnauthorizedException(
      'Permissions changed during authentication. Retry the request.',
    );
  }

  async getCurrentUser(token: string) {
    if (!token) {
      throw new UnauthorizedException('No token provided');
    }

    let payload: any;

    try {
      payload = jwt.verify(token, process.env.JWT_SECRET!);
    } catch (err: any) {
      throw new UnauthorizedException(`Invalid JWT: ${err.name}`);
    }

    return this.getCurrentUserFromPayload(payload);
  }
  /**
   * Signup
   */
  async signup(_data: unknown): Promise<never> {
    throw new ForbiddenException(
      'Public signup is disabled. Contact your administrator for an account.',
    );
  }
  async logout(token: string) {
    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET!) as any;

      const tokenHash = createHash('sha256').update(payload.jti).digest('hex');

      const authToken = await this.authTokensService.findByHash(tokenHash);

      if (authToken) {
        await this.authTokensService.revoke(authToken.id);
      }
    } catch {}
  }

  async renew(
    token: string,
    user: { id: string; email: string; role: string; role_id: string },
  ) {
    let payload: jwt.JwtPayload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET!) as jwt.JwtPayload;
    } catch {
      throw new UnauthorizedException('Invalid or expired session');
    }
    const now = Date.now();
    if (!payload.jti || payload.sub !== user.id || !payload.exp)
      throw new UnauthorizedException('Invalid session');
    if (payload.exp * 1000 - now > 15 * 60_000) return { token };

    const issuedAt = Math.floor(now / 1000);
    const expiresAt = new Date((issuedAt + ACCESS_TOKEN_SECONDS) * 1000);
    const tokenHash = createHash('sha256').update(payload.jti).digest('hex');
    const active = await this.authTokensService.extendActiveSession(
      tokenHash,
      user.id,
      new Date(now),
      expiresAt,
    );
    if (!active)
      throw new UnauthorizedException('Session expired. Sign in again.');
    return {
      token: jwt.sign(
        {
          sub: user.id,
          email: user.email,
          role: user.role,
          role_id: user.role_id,
          type: 'access',
          iat: issuedAt,
        },
        process.env.JWT_SECRET!,
        { expiresIn: ACCESS_TOKEN_SECONDS, jwtid: payload.jti },
      ),
    };
  }

  /**
   * Change Password (authenticated user, knows their current password)
   */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<{ message: string }> {
    const user = await this.userModel.scope('withPassword').findByPk(userId, {
      attributes: ['id', 'password_hash'],
    });

    if (!user) {
      throw new UnauthorizedException('User not found.');
    }

    const valid = await bcrypt.compare(currentPassword, user.password_hash);

    if (!valid) {
      throw new BadRequestException('Current password is incorrect.');
    }

    const isSamePassword = await bcrypt.compare(
      newPassword,
      user.password_hash,
    );

    if (isSamePassword) {
      throw new BadRequestException(
        'New password must be different from the current password.',
      );
    }

    await assertNewPassword(newPassword);
    const passwordHash = await bcrypt.hash(newPassword, 10);

    await user.update({
      password_hash: passwordHash,
    });

    /**
     * Revoke every active session for this user as a security measure.
     * Note: this also logs out the session making this request. If you'd
     * rather keep the current session alive, extend revokeAllForUser to
     * accept an "exclude token id" parameter and pass the current token's
     * jti through from the controller.
     */
    await this.authTokensService.revokeAllForUser(user.id);

    return {
      message: 'Password changed successfully.',
    };
  }

  /**
   * Reset Password
   */
  async resetPassword(
    token: string,
    password: string,
  ): Promise<{
    message: string;
  }> {
    const tokenHash = createHash('sha256').update(token).digest('hex');

    const resetToken = await this.passwordResetModel.findOne({
      where: {
        token_hash: tokenHash,
      },
    });

    if (!resetToken) {
      throw new BadRequestException('Invalid reset token.');
    }

    if (resetToken.used_at) {
      throw new BadRequestException('This reset link has already been used.');
    }

    if (new Date(resetToken.expires_at).getTime() <= Date.now()) {
      throw new BadRequestException('Reset link has expired.');
    }

    const user = await this.userModel.findByPk(resetToken.user_id);

    if (!user) {
      throw new BadRequestException('User not found.');
    }

    await assertNewPassword(password);
    const passwordHash = await bcrypt.hash(password, 10);

    await this.userModel.sequelize!.transaction(async (transaction) => {
      // Serialize resets for an account, then recheck the token after screening
      // and hashing. Two simultaneous uses must not both change the password.
      const lockedUser = await this.userModel.findByPk(user.id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      const lockedToken = await this.passwordResetModel.findOne({
        where: { token_hash: tokenHash },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (
        !lockedUser ||
        !lockedToken ||
        lockedToken.user_id !== user.id ||
        lockedToken.used_at ||
        new Date(lockedToken.expires_at).getTime() <= Date.now()
      ) {
        throw new BadRequestException(
          'Reset link is invalid, expired, or already used.',
        );
      }
      await lockedUser.update({ password_hash: passwordHash }, { transaction });
      await this.passwordResetModel.update(
        { used_at: new Date() },
        {
          where: { user_id: user.id, used_at: null },
          transaction,
        },
      );
      await this.authTokensService.revokeAllForUser(user.id, transaction);
    });

    return {
      message: 'Password reset successfully.',
    };
  }

  async shortcuts(userId: string) {
    const [row] = await this.userModel.sequelize!.query<{
      history: ShortcutHistory | string | null;
      ids: string[] | string | null;
      project: ShortcutProjectDto | string | null;
    }>(
      'SELECT sidebar_shortcuts AS ids, shortcut_project AS project, shortcut_history AS history FROM users WHERE id = $1',
      {
        bind: [userId],
        type: QueryTypes.SELECT,
      },
    );
    // MariaDB returns JSON as text, MySQL may decode it already.
    return {
      ids:
        typeof row?.ids === 'string' ? JSON.parse(row.ids) : (row?.ids ?? []),
      history: parseHistory(row?.history),
      project:
        typeof row?.project === 'string'
          ? JSON.parse(row.project)
          : (row?.project ?? null),
    };
  }

  async saveShortcuts(userId: string, { ids }: ShortcutsDto) {
    await this.userModel.sequelize!.query(
      'UPDATE users SET sidebar_shortcuts = $1 WHERE id = $2',
      { bind: [JSON.stringify(ids), userId] },
    );
    return { ids };
  }

  async saveShortcutProject(userId: string, { id, label }: ShortcutProjectDto) {
    await this.userModel.sequelize!.query(
      'UPDATE users SET shortcut_project = $1 WHERE id = $2',
      { bind: [JSON.stringify({ id, label }), userId] },
    );
    return { id, label };
  }

  async saveShortcutVisit(
    userId: string,
    { kind, to, label }: ShortcutVisitDto,
  ) {
    const db = this.userModel.sequelize!;
    return db.transaction(async (transaction) => {
      const [row] = await db.query<{
        history: ShortcutHistory | string | null;
      }>(
        'SELECT shortcut_history AS history FROM users WHERE id = $1 FOR UPDATE',
        { transaction, bind: [userId], type: QueryTypes.SELECT },
      );
      const history = parseHistory(row?.history);
      if (history.page && history.page.to !== to)
        history.previous = history.page;
      history.page = { to, label };
      history[kind] = history.page;
      await db.query('UPDATE users SET shortcut_history = $1 WHERE id = $2', {
        transaction,
        bind: [JSON.stringify(history), userId],
      });
      return history;
    });
  }
}
