import { createHash, randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Database } from '../db';
import { unauthorized } from '../errors';
import type { LoginInput, RegisterInput } from '../schemas';
import { serializeUser } from '../serializers';

export interface AuthOptions {
  accessSecret: string;
  refreshSecret: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlSeconds: number;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface AccessTokenPayload {
  sub: string;
  role: 'USER' | 'ADMIN';
}

export class AuthService {
  constructor(
    private readonly db: Database,
    private readonly options: AuthOptions,
  ) {}

  async register(input: RegisterInput) {
    const existing = await this.db.query('SELECT id FROM users WHERE email = $1', [input.email]);
    if (existing.rowCount && existing.rowCount > 0) {
      throw unauthorized('EMAIL_ALREADY_EXISTS', 'Пользователь с таким email уже существует');
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const userId = randomUUID();
    const result = await this.db.query(
      `INSERT INTO users (id, email, password_hash, full_name)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [userId, input.email, passwordHash, input.fullName],
    );

    const user = result.rows[0];
    const tokens = await this.createRefreshToken(userId, String(user.role));
    return { user: serializeUser(user), tokens };
  }

  async login(input: LoginInput) {
    const result = await this.db.query('SELECT * FROM users WHERE email = $1', [input.email]);
    const user = result.rows[0];

    if (!user) {
      throw unauthorized('INVALID_CREDENTIALS', 'Неверный email или пароль');
    }

    const passwordMatches = await bcrypt.compare(input.password, String(user.password_hash));
    if (!passwordMatches || String(user.status) !== 'ACTIVE') {
      throw unauthorized('INVALID_CREDENTIALS', 'Неверный email или пароль');
    }

    const tokens = await this.createRefreshToken(String(user.id), String(user.role));
    return { user: serializeUser(user), tokens };
  }

  async refresh(refreshToken: string): Promise<{ user: ReturnType<typeof serializeUser>; tokens: TokenPair }> {
    const tokenHash = this.hashRefreshToken(refreshToken);
    const result = await this.db.query(
      `SELECT rt.id AS token_id, rt.expires_at, rt.revoked_at, u.*
       FROM refresh_tokens rt
       JOIN users u ON u.id = rt.user_id
       WHERE rt.token_hash = $1`,
      [tokenHash],
    );
    const row = result.rows[0];

    if (!row || row.revoked_at !== null || new Date(String(row.expires_at)) <= new Date() || String(row.status) !== 'ACTIVE') {
      throw unauthorized('INVALID_REFRESH_TOKEN', 'Refresh token недействителен');
    }

    await this.db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1', [row.token_id]);
    const tokens = await this.createRefreshToken(String(row.id), String(row.role));
    return { user: serializeUser(row), tokens };
  }

  async logout(refreshToken: string): Promise<void> {
    await this.db.query(
      'UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL',
      [this.hashRefreshToken(refreshToken)],
    );
  }

  verifyAccessToken(token: string): AccessTokenPayload {
    try {
      return jwt.verify(token, this.options.accessSecret) as AccessTokenPayload;
    } catch {
      throw unauthorized('INVALID_ACCESS_TOKEN', 'Access token недействителен или просрочен');
    }
  }

  async getUserById(userId: string) {
    const result = await this.db.query('SELECT * FROM users WHERE id = $1', [userId]);
    if (!result.rows[0]) {
      throw unauthorized('INVALID_ACCESS_TOKEN', 'Access token недействителен или просрочен');
    }
    return result.rows[0];
  }

  private async createRefreshToken(userId: string, role: string): Promise<TokenPair> {
    const accessToken = jwt.sign(
      { sub: userId, role },
      this.options.accessSecret,
      { expiresIn: this.options.accessTokenTtlSeconds },
    );

    const refreshToken = randomBytes(48).toString('base64url');
    const expiresAt = new Date(Date.now() + this.options.refreshTokenTtlSeconds * 1000);

    await this.db.query(
      `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [randomUUID(), userId, this.hashRefreshToken(refreshToken), expiresAt],
    );

    return { accessToken, refreshToken };
  }

  private hashRefreshToken(token: string): string {
    return createHash('sha256').update(`${token}.${this.options.refreshSecret}`).digest('hex');
  }
}
