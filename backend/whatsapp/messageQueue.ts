import { logger } from '../utils/logger';

type QueueTask = {
  action: () => Promise<void>;
  retries: number;
};

export class MessageQueue {
  private queue: QueueTask[] = [];
  private processing = false;

  enqueue(action: () => Promise<void>) {
    this.queue.push({ action, retries: 0 });
    if (!this.processing) {
      void this.process();
    }
  }

  private async process() {
    this.processing = true;
    while (this.queue.length > 0) {
      const item = this.queue[0];
      try {
        await item.action();
        this.queue.shift();
      } catch (error) {
        item.retries += 1;
        if (item.retries > 3) {
          logger.error('whatsapp.queue.failed', { retries: item.retries, error: String(error) });
          this.queue.shift();
        } else {
          const backoff = item.retries * 1000;
          logger.warn('whatsapp.queue.retry', { retries: item.retries, backoff });
          await new Promise((resolve) => setTimeout(resolve, backoff));
        }
      }
    }
    this.processing = false;
  }
}
