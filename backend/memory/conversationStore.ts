import fs from 'node:fs';
import path from 'node:path';

export interface ConversationMessage {
  role: 'user' | 'assistant' | 'tool';
  content: string;
  timestamp: number;
}

export interface ConversationEntry {
  jid: string;
  messages: ConversationMessage[];
}

const FILE = path.join(process.cwd(), 'storage', 'conversations.json');
const TTL_MS = 30 * 24 * 60 * 60 * 1000;

export class ConversationStore {
  private cache = new Map<string, ConversationMessage[]>();

  constructor() {
    this.rehydrate();
  }

  addMessage(jid: string, message: Omit<ConversationMessage, 'timestamp'>) {
    this.cleanup();
    const existing = this.cache.get(jid) || [];
    existing.push({ ...message, timestamp: Date.now() });
    this.cache.set(jid, existing);
    this.persist();
  }

  getMessages(jid: string) {
    this.cleanup();
    return this.cache.get(jid) || [];
  }

  private rehydrate() {
    if (!fs.existsSync(FILE)) return;
    const data = JSON.parse(fs.readFileSync(FILE, 'utf-8')) as ConversationEntry[];
    data.forEach((entry) => this.cache.set(entry.jid, entry.messages));
    this.cleanup();
  }

  private cleanup() {
    const minTs = Date.now() - TTL_MS;
    for (const [jid, messages] of this.cache.entries()) {
      const filtered = messages.filter((msg) => msg.timestamp >= minTs);
      if (filtered.length === 0) this.cache.delete(jid);
      else this.cache.set(jid, filtered);
    }
  }

  private persist() {
    const entries: ConversationEntry[] = Array.from(this.cache.entries()).map(([jid, messages]) => ({ jid, messages }));
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(entries, null, 2));
  }
}
