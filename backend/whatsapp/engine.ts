import { logger } from '../utils/logger';

export interface IncomingMessage {
  from: string;
  body: string;
}

export function shouldIgnoreMessage(msg: IncomingMessage): boolean {
  if (msg.from === 'status@broadcast') return true;
  return false;
}

export async function sendWhatsAppText(to: string, body: string): Promise<void> {
  logger.info('whatsapp.send', { to, body });
}
