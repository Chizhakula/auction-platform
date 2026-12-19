import { newDb } from 'pg-mem';
import type { Database, DbClient, QueryResultLike } from '../src/db';

export async function createMemoryDatabase() {
  const memory = newDb();
  const pg = memory.adapters.createPg();
  const pgClient = new pg.Client();
  await pgClient.connect();

  const query = async <T = Record<string, unknown>>(
    text: string,
    values: readonly unknown[] = [],
  ): Promise<QueryResultLike<T>> => {
    return (await pgClient.query(text, [...values])) as unknown as QueryResultLike<T>;
  };

  const client: DbClient = {
    query,
    release: () => undefined,
  };

  const db: Database = {
    query,
    connect: async () => client,
    transaction: async <T>(handler: (client: Database) => Promise<T>) => handler(db),
    close: async () => {
      await pgClient.end();
    },
  };

  return { db, memory };
}
