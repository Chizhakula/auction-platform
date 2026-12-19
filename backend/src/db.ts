import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Pool, type PoolClient } from 'pg';

export interface QueryResultLike<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number | null;
}

export interface Queryable {
  query<T = Record<string, unknown>>(
    text: string,
    values?: readonly unknown[],
  ): Promise<QueryResultLike<T>>;
}

export interface DbClient extends Queryable {
  release(): void | Promise<void>;
}

export interface Database extends Queryable {
  connect(): Promise<DbClient>;
  transaction<T>(handler: (client: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export class PgDatabase implements Database {
  private readonly pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString });
  }

  query<T = Record<string, unknown>>(
    text: string,
    values: readonly unknown[] = [],
  ): Promise<QueryResultLike<T>> {
    return this.pool.query(text, [...values]) as unknown as Promise<QueryResultLike<T>>;
  }

  async connect(): Promise<DbClient> {
    return (await this.pool.connect()) as unknown as DbClient;
  }

  async transaction<T>(handler: (client: Queryable) => Promise<T>): Promise<T> {
    const client = await this.connect();
    try {
      await client.query('BEGIN');
      const result = await handler(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      await client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export async function migrate(database: Database): Promise<void> {
  const filePath = path.resolve(process.cwd(), 'migrations', '001_init.sql');
  const sql = readFileSync(filePath, 'utf8');
  const statements = sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);

  for (const statement of statements) {
    await database.query(statement);
  }
}

export type { PoolClient };
