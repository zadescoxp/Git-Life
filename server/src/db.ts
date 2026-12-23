import { PGlite } from '@electric-sql/pglite';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

export type Query = <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;
export type Db = {
  query: Query;
  /** Everything in it happens, or none of it does. */
  transaction<T>(work: (query: Query) => Promise<T>): Promise<T>;
  close(): Promise<void>;
};

/** Any fixed number will do. It keeps a second game server away from the same chips. */
const LOCK = 7_317_204;

/** A real Postgres, for a server on the internet. */
export async function openPostgres(url: string, lost: (error: Error) => void): Promise<Db> {
  const pool = new pg.Pool({ connectionString: url, max: 5 });
  // Idle connections can drop. The next query opens a new one.
  pool.on('error', () => {});
  const guard = new pg.Client({ connectionString: url, keepAlive: true });
  try {
    await guard.connect();
    const { rows } = await guard.query<{ mine: boolean }>('select pg_try_advisory_lock($1) as mine', [LOCK]);
    if (!rows[0]?.mine) throw new Error('Another Commit Casino server is already using this database.');
  } catch (error) {
    await Promise.allSettled([guard.end(), pool.end()]);
    throw error;
  }
  guard.on('error', lost);
  return {
    query: async <T>(sql: string, params?: unknown[]) => (await pool.query(sql, params)).rows as T[],
    transaction: async (work) => {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const result = await work(async <T>(sql: string, params?: unknown[]) => (await client.query(sql, params)).rows as T[]);
        await client.query('commit');
        client.release();
        return result;
      } catch (error) {
        // A connection in an unknown state is thrown away.
        await client.query('rollback').then(() => client.release(), () => client.release(true));
        throw error;
      }
    },
    close: async () => {
      guard.removeAllListeners('error').on('error', () => {});
      await Promise.allSettled([pool.end(), guard.end()]);
    },
  };
}

/** Postgres inside this program, kept in a folder. Nothing to install. Without a folder it forgets everything. */
export async function openLocal(folder?: string): Promise<Db> {
  const unlock = folder ? claim(folder) : () => {};
  const db = await PGlite.create(folder ? { dataDir: join(folder, 'db') } : {}).catch((error: unknown) => {
    unlock();
    throw error;
  });
  return {
    query: async <T>(sql: string, params?: unknown[]) => (await db.query<T>(sql, params)).rows,
    transaction: (work) => db.transaction((tx) => work(async <T>(sql: string, params?: unknown[]) => (await tx.query<T>(sql, params)).rows)),
    close: async () => {
      await db.close();
      unlock();
    },
  };
}

/** Two programs writing to one folder would ruin it, so the first one leaves its number at the door. */
function claim(folder: string): () => void {
  mkdirSync(folder, { recursive: true });
  const file = join(folder, 'in-use');
  if (existsSync(file)) {
    const owner = Number(readFileSync(file, 'utf8'));
    if (owner !== process.pid && running(owner)) throw new Error(`Another Commit Casino server (process ${owner}) is already using ${folder}. Stop it first.`);
    rmSync(file);
  }
  writeFileSync(file, String(process.pid), { flag: 'wx' });
  return () => rmSync(file, { force: true });
}

function running(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}
