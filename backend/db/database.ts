import fs from 'node:fs';
import path from 'node:path';
import { DbSchema } from './types';

const DB_PATH = path.join(process.cwd(), 'storage', 'db.json');

const defaultDb: DbSchema = {
  budgets: [],
  transactions: [],
  clients: [],
  config: {
    openAIApiKey: process.env.OPENAI_API_KEY,
    masterJid: process.env.MASTER_JID || '5511961240197@c.us',
  },
};

export function readDb(): DbSchema {
  if (!fs.existsSync(DB_PATH)) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    fs.writeFileSync(DB_PATH, JSON.stringify(defaultDb, null, 2));
    return defaultDb;
  }

  const parsed = JSON.parse(fs.readFileSync(DB_PATH, 'utf-8')) as Partial<DbSchema>;
  return {
    ...defaultDb,
    ...parsed,
    config: { ...defaultDb.config, ...(parsed.config || {}) },
    budgets: parsed.budgets || [],
    transactions: parsed.transactions || [],
    clients: parsed.clients || [],
  };
}

export function writeDb(db: DbSchema): void {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}
