import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import { createOpenAIClient } from './core/openaiClient';
import { buildInstruction } from './core/buildInstruction';
import { readDb, writeDb } from './db/database';
import { ConversationStore } from './memory/conversationStore';
import { addBudget } from './tools/budgetTools';
import { generateBudgetPdf } from './pdf/budgetPdf';
import { MessageQueue } from './whatsapp/messageQueue';
import { sendWhatsAppText } from './whatsapp/engine';
import { logger } from './utils/logger';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const memory = new ConversationStore();
const queue = new MessageQueue();
let db = readDb();
let openai = db.config.openAIApiKey ? createOpenAIClient(db.config.openAIApiKey) : null;

app.get('/health', (_req, res) => res.json({ ok: true }));

app.get('/api/system/data', (_req, res) => {
  db = readDb();
  res.json(db);
});

app.post('/api/system/openai-key', (req, res) => {
  const apiKey = String(req.body?.apiKey || '');
  db.config.openAIApiKey = apiKey;
  writeDb(db);
  openai = apiKey ? createOpenAIClient(apiKey) : null;
  logger.info('openai.key.updated');
  res.json({ ok: true });
});

app.post('/api/ai/dispatch', async (req, res) => {
  const from = String(req.body?.from || 'panel:master');
  const text = String(req.body?.text || '');
  const role = from.includes('master') ? 'master' : 'client';

  memory.addMessage(from, { role: 'user', content: text });
  const instruction = buildInstruction(role);

  let responseText = `(${role}) ${instruction}`;
  if (openai) {
    try {
      const resp = await openai.responses.create({
        model: 'gpt-4.1-mini',
        instructions: instruction,
        input: text,
      });
      responseText = resp.output_text || responseText;
    } catch (error) {
      logger.error('api.openai.failed', { error: String(error) });
    }
  }

  memory.addMessage(from, { role: 'assistant', content: responseText });
  res.json({ text: responseText, memory: memory.getMessages(from) });
});

app.post('/api/tools/add_budget', (req, res) => {
  db = readDb();
  const { budget, summary } = addBudget(db, req.body || {});
  writeDb(db);
  logger.info('tool.add_budget', { budgetId: budget.id });
  res.json({ budget, summary });
});

app.get('/api/budgets/:id/pdf', async (req, res) => {
  db = readDb();
  const budget = db.budgets.find((item) => item.id === req.params.id);
  if (!budget) return res.status(404).json({ error: 'Budget não encontrado' });

  const pdf = await generateBudgetPdf(budget);
  res.setHeader('Content-Type', 'application/pdf');
  res.send(pdf);
});

app.post('/api/budgets/decision', (req, res) => {
  db = readDb();
  const { id, action } = req.body as { id: string; action: 'Aprovado' | 'Recusado' };
  const budget = db.budgets.find((item) => item.id === id);
  if (!budget) return res.status(404).json({ error: 'Orçamento não encontrado' });

  budget.status = action;
  writeDb(db);

  if (action === 'Aprovado') {
    queue.enqueue(async () => sendWhatsAppText(db.config.masterJid, `Orçamento ${budget.id} aprovado para envio.`));
  }

  res.json({ budgets: db.budgets });
});

const port = Number(process.env.PORT || 3001);
app.listen(port, () => logger.info('server.started', { port }));
