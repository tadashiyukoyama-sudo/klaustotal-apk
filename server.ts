import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import qrcode from 'qrcode';
import pkg from 'whatsapp-web.js';
import OpenAI from 'openai';
import os from 'os';
import multer from 'multer';
import PDFDocument from 'pdfkit';
import crypto from 'crypto';

const { Client: WhatsAppClient, LocalAuth, MessageMedia } = pkg as any;

dotenv.config();

const app = express();
const PORT = 3001;

// =========================
// Config
// =========================
const CESAR_NUMBER = '5511961240197@c.us';
const DB_DIR = process.env.DB_DIR || path.join(process.cwd(), 'bd');
const DB_PATH = path.join(DB_DIR, 'db.json');

// Templates (PDFs e outros arquivos) armazenados localmente
const TEMPLATES_DIR = path.join(DB_DIR, 'templates');
if (!fs.existsSync(TEMPLATES_DIR)) fs.mkdirSync(TEMPLATES_DIR, { recursive: true });

// Onde ficam as chaves (panel vai escrever aqui)
const ENV_PATH = process.env.ENV_PATH || path.join(process.cwd(), '.env');
const ENV_LOCAL_PATH = process.env.ENV_LOCAL_PATH || path.join(process.cwd(), '.env.local');

if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });

app.use(cors() as any);
app.use(express.json({ limit: '50mb' }) as any);

// =========================
// State / Logs
// =========================
let lastDbUpdate = Date.now();
let activityLogs: any[] = [];
let currentState = { connected: false, qr: null as string | null, status: 'initializing' };

const addLog = (msg: string, type: 'ia' | 'sys' | 'user' = 'sys') => {
  activityLogs.unshift({ msg, type, time: new Date().toLocaleTimeString() });
  if (activityLogs.length > 80) activityLogs.pop();
};

// =========================
// DB helpers
// =========================
const getDb = () => {
  if (!fs.existsSync(DB_PATH)) {
    const initial = {
      clients: [],
      transactions: [],
      budgets: [],
      agenda: [],
      templates: [],
      activeProfile: 'PROSPECTING_ALFA',
      companies: { bellarte: 'Bellarte Pinturas', alfa: 'Alfa DDT', personal: 'Vida Pessoal' },
      config: {
        klausPrompt: 'Yukoyama Engine: Controle Total para César.',
        prospectingAlfaPrompt: 'Abordagem AlfaDDT: Pergunta sobre controle de pragas e oferece plano de 89.90.',
        prospectingCustomPrompt: 'Perfil de Prospecção Customizável.',
        attendantPrompt: 'Suporte focado na satisfação do cliente.',
        companyDetails: {
          bellarte: { nome: 'Bellarte Pinturas' },
          alfa: { nome: 'Alfa DDT' },
          personal: { nome: 'Vida Pessoal' },
        },
        docTemplates: {
          bellarte: {
            budgetMessage: '🧾 *ORÇAMENTO — {{COMPANY_NAME}}*\n\nCliente: {{CLIENT_NAME}}\nServiço: {{SERVICE}}\nValor: R$ {{VALUE}}\nData: {{DATE}}\n\n{{COMPANY_PHONE}}',
            proposal: 'PROPOSTA — {{COMPANY_NAME}}\n\nCliente: {{CLIENT_NAME}}\nServiço: {{SERVICE}}\nValor: R$ {{VALUE}}\nData: {{DATE}}',
            contract: 'CONTRATO — {{COMPANY_NAME}}\n\nCliente: {{CLIENT_NAME}}\nServiço: {{SERVICE}}\nValor: R$ {{VALUE}}\nData: {{DATE}}',
          },
          alfa: {
            budgetMessage: '🧾 *ORÇAMENTO — {{COMPANY_NAME}}*\n\nCliente: {{CLIENT_NAME}}\nServiço: {{SERVICE}}\nValor: R$ {{VALUE}}\nData: {{DATE}}\n\nAtendimento 24h — {{COMPANY_PHONE}}',
            proposal: 'PROPOSTA — {{COMPANY_NAME}}\n\nCliente: {{CLIENT_NAME}}\nServiço: {{SERVICE}}\nValor: R$ {{VALUE}}\nData: {{DATE}}',
            contract: 'CONTRATO — {{COMPANY_NAME}}\n\nCliente: {{CLIENT_NAME}}\nServiço: {{SERVICE}}\nValor: R$ {{VALUE}}\nData: {{DATE}}',
          },
          personal: { budgetMessage: '{{TEXT}}', proposal: '{{TEXT}}', contract: '{{TEXT}}' }
        }
      },
    };
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2));
    return initial;
  }

  const loaded = JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
  // Normalização: garante chaves novas sem quebrar db antigo
  loaded.config = loaded.config || {};
  loaded.config.companyDetails = loaded.config.companyDetails || { bellarte: { nome: loaded.companies?.bellarte || 'Bellarte Pinturas' }, alfa: { nome: loaded.companies?.alfa || 'Alfa DDT' }, personal: { nome: loaded.companies?.personal || 'Vida Pessoal' } };
  loaded.config.docTemplates = loaded.config.docTemplates || {
    bellarte: { budgetMessage: '🧾 *ORÇAMENTO — {{COMPANY_NAME}}*\n\nCliente: {{CLIENT_NAME}}\nServiço: {{SERVICE}}\nValor: R$ {{VALUE}}\nData: {{DATE}}', proposal: 'PROPOSTA — {{COMPANY_NAME}}\n\nCliente: {{CLIENT_NAME}}\nServiço: {{SERVICE}}\nValor: R$ {{VALUE}}\nData: {{DATE}}', contract: 'CONTRATO — {{COMPANY_NAME}}\n\nCliente: {{CLIENT_NAME}}\nServiço: {{SERVICE}}\nValor: R$ {{VALUE}}\nData: {{DATE}}' },
    alfa: { budgetMessage: '🧾 *ORÇAMENTO — {{COMPANY_NAME}}*\n\nCliente: {{CLIENT_NAME}}\nServiço: {{SERVICE}}\nValor: R$ {{VALUE}}\nData: {{DATE}}', proposal: 'PROPOSTA — {{COMPANY_NAME}}\n\nCliente: {{CLIENT_NAME}}\nServiço: {{SERVICE}}\nValor: R$ {{VALUE}}\nData: {{DATE}}', contract: 'CONTRATO — {{COMPANY_NAME}}\n\nCliente: {{CLIENT_NAME}}\nServiço: {{SERVICE}}\nValor: R$ {{VALUE}}\nData: {{DATE}}' },
    personal: { budgetMessage: '{{TEXT}}', proposal: '{{TEXT}}', contract: '{{TEXT}}' }
  };
  loaded.templates = Array.isArray(loaded.templates) ? loaded.templates : [];
  return loaded;
};

const saveDb = (data: any) => {
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2));
  fs.renameSync(tmpPath, DB_PATH);
  lastDbUpdate = Date.now();
};

// =========================
// .env helpers
// =========================
function upsertEnvValue(filePath: string, key: string, value: string) {
  const exists = fs.existsSync(filePath);
  const content = exists ? fs.readFileSync(filePath, 'utf-8') : '';
  const lines = content.split(/\r?\n/);
  const keyRegex = new RegExp(`^\\s*${key}\\s*=`);

  let found = false;
  const next = lines.map((l) => {
    if (keyRegex.test(l)) {
      found = true;
      return `${key}=${JSON.stringify(value)}`;
    }
    return l;
  });

  if (!found) {
    if (next.length && next[next.length - 1].trim() !== '') next.push('');
    next.push(`${key}=${JSON.stringify(value)}`);
  }

  fs.writeFileSync(filePath, next.join('\n'));
}

function maskKey(v?: string | null) {
  if (!v) return '';
  const s = String(v);
  if (s.length <= 8) return '••••••••';
  return `${s.slice(0, 3)}••••••${s.slice(-3)}`;
}

function renderTemplate(tpl: string, vars: Record<string, any>) {
  let out = String(tpl || '');
  for (const [k, v] of Object.entries(vars)) {
    out = out.split(`{{${k}}}`).join(String(v ?? ''));
  }
  // remove placeholders restantes
  out = out.replace(/\{\{[^}]+\}\}/g, '');
  return out;
}

function money(v: any) {
  const n = Number(v || 0);
  return n.toFixed(2).replace('.', ',');
}

function generateBudgetPdfBuffer(db: any, budget: any): Promise<Buffer> {
  const companyKey = (budget.company || 'bellarte');
  const details: any = db.config?.companyDetails?.[companyKey] || {};
  const companyName = (companyKey === 'alfa' ? db.companies?.alfa : companyKey === 'personal' ? db.companies?.personal : db.companies?.bellarte) || details.nome || '';

  const doc = new PDFDocument({ size: 'A4', margin: 50 });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  return new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err) => reject(err));

  doc.fontSize(18).text(`ORÇAMENTO — ${companyName}`, { align: 'center' });
  doc.moveDown(1);

  doc.fontSize(11);
  const headerLines = [
    details.cnpj ? `CNPJ: ${details.cnpj}` : '',
    details.endereco ? `Endereço: ${details.endereco}` : '',
    details.telefone ? `Telefone: ${details.telefone}` : '',
    details.email ? `E-mail: ${details.email}` : '',
    details.site ? `Site: ${details.site}` : '',
    details.pix ? `PIX: ${details.pix}` : '',
  ].filter(Boolean);
  if (headerLines.length) {
    doc.text(headerLines.join('\n'));
    doc.moveDown(1);
  }

  doc.fontSize(12).text(`ID: ${budget.id}`);
  doc.text(`Cliente: ${budget.cliente || ''}`);
  doc.text(`Contato: ${budget.contato || ''}`);
  doc.text(`Data: ${budget.data || new Date().toLocaleDateString('pt-BR')}`);
  doc.moveDown(1);

  doc.fontSize(12).text('Detalhes do Serviço', { underline: true });
  doc.moveDown(0.5);
  doc.fontSize(11).text(`Serviço: ${budget.servico || ''}`);
  doc.text(`Valor: R$ ${money(budget.valor)}`);
  doc.moveDown(1.5);

  doc.fontSize(10).fillColor('gray').text(`Status: ${budget.status || 'Pendente'}`);
    doc.end();
  });
}

// =========================
// OpenAI (Responses)
// =========================
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

type SessionState = { previousResponseId?: string };
const coreSessions = new Map<string, SessionState>();

// NOTE (Responses API): tools expect {type:"function", name, description, parameters}
// (NOT nested under a "function" key like Chat Completions).
const CORE_TOOLS: any[] = [
  {
    type: 'function',
    name: 'add_client',
    description: 'Adiciona um cliente ao CRM (Bellarte/Alfa).',
    parameters: {
      type: 'object',
      properties: {
        nome: { type: 'string' },
        telefone: { type: 'string' },
        empresa: { type: 'string', description: 'Bellarte Pinturas | Alfa DDT | Vida Pessoal' },
        status: { type: 'string', enum: ['Lead', 'Interessado', 'Desqualificado'] },
        observacoes: { type: 'string' },
      },
      required: ['nome', 'telefone'],
    },
  },
  {
    type: 'function',
    name: 'add_budget',
    description: 'Cria um orçamento (sempre como Pendente; envio ao cliente somente após aprovação do Master).',
    parameters: {
      type: 'object',
      properties: {
        cliente: { type: 'string' },
        servico: { type: 'string' },
        valor: { type: 'number' },
        company: { type: 'string', description: 'bellarte | alfa | personal (opcional). Se omitido, inferido pelo perfil ativo.' },
      },
      required: ['cliente', 'servico', 'valor'],
    },
  },
  {
    type: 'function',
    name: 'add_transaction',
    description: 'Registra uma entrada/saída financeira.',
    parameters: {
      type: 'object',
      properties: {
        tipo: { type: 'string', enum: ['Entrada', 'Saída', 'Receber', 'Pagar'] },
        valor: { type: 'number' },
        descricao: { type: 'string' },
        empresa: { type: 'string' },
      },
      required: ['tipo', 'valor', 'descricao', 'empresa'],
    },
  },
  {
    type: 'function',
    name: 'add_event',
    description: 'Cria um agendamento.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        date: { type: 'string', description: 'YYYY-MM-DD' },
        time: { type: 'string', description: 'HH:mm' },
        company: { type: 'string' },
      },
      required: ['title', 'date', 'time'],
    },
  },
  {
    type: 'function',
    name: 'get_finance_summary',
    description: 'Retorna resumo de saldo (pode filtrar por empresa).',
    parameters: {
      type: 'object',
      properties: {
        empresa: { type: 'string', description: 'Nome da empresa ou Todas' },
      },
    },
  },
  {
    type: 'function',
    name: 'list_recent_clients',
    description: 'Lista clientes mais recentes.',
    parameters: {
      type: 'object',
      properties: {
        limit: { type: 'number' },
      },
    },
  },
  {
    type: 'function',
    name: 'list_templates',
    description: 'Lista modelos de documentos (arquivos) disponíveis para envio.',
    parameters: {
      type: 'object',
      properties: {
        company: { type: 'string', description: 'bellarte | alfa | personal (opcional)' },
        docType: { type: 'string', description: 'proposal | contract | budget | other (opcional)' },
      },
    },
  },
  {
    type: 'function',
    name: 'send_template',
    description: 'Envia um modelo de documento (PDF/arquivo) para um número ou para o Mestre.',
    parameters: {
      type: 'object',
      properties: {
        templateId: { type: 'string' },
        to: { type: 'string', description: 'Telefone (55...) ou "master"' },
        caption: { type: 'string' },
      },
      required: ['templateId', 'to'],
    },
  },
];

function buildInstruction(db: any, opts: { channel: string; isMaster: boolean; from: string; module?: string }) {
  const { channel, isMaster, from, module } = opts;

  const header = `VOCÊ É O KLAUS OS. Canal: ${channel}. Remetente: ${from}. Data/hora: ${new Date().toLocaleString('pt-BR')}.`;

  if (isMaster) {
    return `${header}\n\n${db.config?.klausPrompt || ''}\n\nREGRAS MESTRE:\n- Você é um gerente operacional e financeiro do César.\n- Quando o usuário pedir ações, use ferramentas.\n- Orçamentos criados por ferramentas ficam PENDENTES e só são enviados ao cliente após o Master aprovar (WhatsApp: APROVAR <id>).\n- Seja direto e executivo.\n- Nunca se apresente como desenvolvedor.\n- Nunca fale de código a menos que o Master peça explicitamente.`;
  }

  // Cliente
  let profilePrompt = db.config?.attendantPrompt || 'Atendimento objetivo.';
  if (db.activeProfile === 'PROSPECTING_ALFA') profilePrompt = db.config?.prospectingAlfaPrompt || profilePrompt;
  if (db.activeProfile === 'PROSPECTING_CUSTOM') profilePrompt = db.config?.prospectingCustomPrompt || profilePrompt;

  return `${header}\n\nVOCÊ NÃO É O DESENVOLVEDOR. Você é um atendente profissional.\n\nPERFIL ATIVO: ${db.activeProfile}\n${profilePrompt}\n\nREGRAS CLIENTE:\n- Não mencione sistema interno, painel, nem desenvolvimento.\n- Se o cliente pedir orçamento, você pode criar via add_budget (PENDENTE) e informar que será confirmado em seguida.\n- Seja educado e persuasivo, sem prometer coisas impossíveis.`;
}

async function runCoreAgent(params: {
  sessionKey: string;
  db: any;
  channel: 'whatsapp' | 'panel' | 'jarvis';
  from: string;
  isMaster: boolean;
  module?: string;
  text: string;
  // multimodal (ex.: image) para o Core (Responses)
  media?: { kind: 'image'; dataUrl: string };
  wwClient?: any;
}) {
  const { sessionKey, db, channel, from, isMaster, module, text, wwClient, media } = params;
  if (!process.env.OPENAI_API_KEY) {
    return { text: '⚠️ OPENAI_API_KEY não configurada. Vá em Cérebro IA → Chaves e salve a chave.', didMutateDb: false };
  }

  const instruction = buildInstruction(db, { channel, isMaster, from, module });
  const session = coreSessions.get(sessionKey) || {};

  // Input list cresce automaticamente via previous_response_id
  // Se houver imagem, mandamos input_text + input_image (multimodal).
  const userContent = media?.kind === 'image'
    ? [
        { type: 'input_text', text: text || 'Analise a imagem e responda.' },
        { type: 'input_image', image_url: media.dataUrl },
      ]
    : text;

  const input: any[] = [{ role: 'user', content: userContent }];

  let response = await openai.responses.create({
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    instructions: instruction,
    tools: CORE_TOOLS,
    input,
    previous_response_id: session.previousResponseId,
  });

  let didMutateDb = false;

  // Tool loop (até não ter mais function_call)
  // Baseado no guia oficial de function calling com Responses
  // https://developers.openai.com/api/docs/guides/function-calling/
  // (a estrutura é: response.output[] com itens type=function_call)
  while (true) {
    const toolCalls = (response.output || []).filter((it: any) => it && it.type === 'function_call');
    if (!toolCalls.length) break;

    for (const toolCallRaw of toolCalls) {
      const toolCall: any = toolCallRaw;
      const name = toolCall.name;
      let args: any = {};
      try {
        args = JSON.parse(toolCall.arguments || '{}');
      } catch {
        args = {};
      }

      addLog(`[CORE TOOL]: ${name}`, 'ia');

      let toolResult: any = { ok: true };

      if (name === 'add_client') {
        db.clients.push({
          ...args,
          id: Date.now().toString(),
          status: args.status || 'Lead',
        });
        didMutateDb = true;
        toolResult = { ok: true, message: 'Cliente adicionado.' };
      }

      if (name === 'add_budget') {
        const id = Date.now().toString();
        const contato = from; // ex: 55...@c.us (ou 'panel:master')
        const inferredCompany = (args.company || (() => {
          const ap = String(db.activeProfile || '').toUpperCase();
          if (ap.includes('ALFA')) return 'alfa';
          return 'bellarte';
        })());
        const budget = {
          ...args,
          id,
          data: new Date().toISOString().split('T')[0],
          status: 'Pendente',
          contato,
          canal: channel,
          company: inferredCompany,
        };
        db.budgets.push(budget);
        didMutateDb = true;

        // Notifica Master no WhatsApp quando veio de um cliente
        if (channel === 'whatsapp' && !isMaster && wwClient) {
          try {
            const summary = `📝 *ORÇAMENTO PENDENTE*\nID: *${id}*\nCliente: ${args.cliente}\nServiço: ${args.servico}\nValor: R$ ${Number(args.valor).toFixed(2)}\nContato: ${from}\n\nResponda: *APROVAR ${id}* ou *RECUSAR ${id}*`;
            await wwClient.sendMessage(CESAR_NUMBER, summary);
          } catch (e: any) {
            addLog(`Falha ao notificar Master: ${e?.message || e}`, 'sys');
          }
        }

        toolResult = { ok: true, message: `Orçamento criado como Pendente (ID ${id}).` };

        // Envia ao mestre o PDF do orçamento (para abrir no celular), além do resumo.
        // Não envia ao cliente até aprovação (hard rule).
        try {
          const pdfBuf = await generateBudgetPdfBuffer(db, budget);
          const media = new MessageMedia('application/pdf', pdfBuf.toString('base64'), `orcamento-${id}.pdf`);
          await wwClient.sendMessage(CESAR_NUMBER, media, { caption: `Orçamento pendente ID ${id}` });
        } catch (e: any) {
          addLog(`Falha ao gerar/enviar PDF do orçamento ao mestre: ${e?.message || e}`, 'sys');
        }
      }

      if (name === 'add_transaction') {
        db.transactions.unshift({
          ...args,
          id: Date.now().toString(),
          status: 'Concluído',
        });
        didMutateDb = true;
        toolResult = { ok: true, message: 'Transação registrada.' };
      }

      if (name === 'add_event') {
        db.agenda.push({
          ...args,
          id: Date.now().toString(),
          reminderSent: false,
        });
        didMutateDb = true;
        toolResult = { ok: true, message: 'Agendamento criado.' };
      }

      if (name === 'get_finance_summary') {
        const empresa = args.empresa || 'Todas';
        const txs = db.transactions.filter((t: any) => empresa === 'Todas' || t.empresa === empresa);
        const total = txs.reduce((acc: number, t: any) => (t.tipo === 'Entrada' || t.tipo === 'Receber') ? acc + Number(t.valor || 0) : acc - Number(t.valor || 0), 0);
        toolResult = { ok: true, empresa, saldo: total, message: `Saldo atual para ${empresa}: R$ ${total.toFixed(2)}` };
      }

      if (name === 'list_recent_clients') {
        const limit = Math.max(1, Math.min(50, Number(args.limit || 5)));
        const list = db.clients.slice(-limit).map((c: any) => ({ nome: c.nome, status: c.status, telefone: c.telefone }));
        toolResult = { ok: true, limit, clients: list };
      }

      if (name === 'list_templates') {
        const company = String(args.company || '').trim();
        const docType = String(args.docType || '').trim();
        let list = Array.isArray(db.templates) ? db.templates : [];
        if (company) list = list.filter((t: any) => t.company === company);
        if (docType) list = list.filter((t: any) => t.docType === docType);
        toolResult = { ok: true, count: list.length, templates: list.map((t: any) => ({ id: t.id, name: t.originalName || t.name, company: t.company, docType: t.docType })) };
      }

      if (name === 'send_template') {
        const templateId = String(args.templateId || '').trim();
        const toRaw = String(args.to || '').trim();
        const caption = String(args.caption || '').trim();
        const tpl = (Array.isArray(db.templates) ? db.templates : []).find((t: any) => t.id === templateId);
        if (!tpl) {
          toolResult = { ok: false, message: `Modelo não encontrado: ${templateId}` };
        } else if (!wwClient) {
          toolResult = { ok: false, message: 'WhatsApp não está disponível neste canal.' };
        } else {
          const filePath = path.join(TEMPLATES_DIR, tpl.filename);
          if (!fs.existsSync(filePath)) {
            toolResult = { ok: false, message: 'Arquivo do modelo não existe no disco.' };
          } else {
            const to = (toRaw.toLowerCase() === 'master') ? CESAR_NUMBER : (toRaw.includes('@c.us') ? toRaw : `${toRaw.replace(/\D/g, '')}@c.us`);
            const base64 = fs.readFileSync(filePath).toString('base64');
            const media = new MessageMedia(tpl.mimetype || 'application/pdf', base64, tpl.originalName || tpl.name || 'documento.pdf');
            await wwClient.sendMessage(to, media, caption ? { caption } : undefined);
            toolResult = { ok: true, message: `Enviado para ${toRaw}` };
          }
        }
      }

      if (didMutateDb) saveDb(db);

      // Envia o output da tool de volta para o modelo (call_id é obrigatório)
      input.push({
        type: 'function_call_output',
        call_id: toolCall.call_id,
        output: JSON.stringify(toolResult),
      });
    }

    response = await openai.responses.create({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      instructions: instruction,
      tools: CORE_TOOLS,
      input,
      previous_response_id: response.id,
    });
  }

  // guarda contexto
  coreSessions.set(sessionKey, { previousResponseId: response.id });

  return { text: response.output_text || 'Ok.', didMutateDb };
}

// =========================
// WhatsApp Client
// =========================
const wwClient = new WhatsAppClient({
  authStrategy: new LocalAuth({ dataPath: './.wwebjs_auth' }),
  puppeteer: { headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] },
});

wwClient.on('qr', async (qr: string) => {
  currentState.qr = await qrcode.toDataURL(qr);
  currentState.status = 'qr_ready';
});

wwClient.on('ready', () => {
  currentState.connected = true;
  currentState.status = 'connected';
  addLog('Klaus Pocket pronto para o Mestre César.', 'sys');
});


let isWhatsAppInitializing = false;

async function safeInitializeWhatsApp() {
  if (isWhatsAppInitializing) return;
  isWhatsAppInitializing = true;
  currentState.status = 'starting';
  try {
    await wwClient.initialize();
  } catch (e: any) {
    currentState.connected = false;
    currentState.qr = null;
    currentState.status = 'error';
    addLog(`Falha ao iniciar WhatsApp: ${e?.message || e}`, 'sys');
  } finally {
    isWhatsAppInitializing = false;
  }
}

// Aprovação/Recusa por WhatsApp (hard rule)
async function applyBudgetDecision(id: string, action: 'Aprovado' | 'Recusado') {
  const db = getDb();
  const b = db.budgets.find((x: any) => x.id === id);

  if (!b) return { ok: false as const, reply: `⚠️ Não achei orçamento com ID ${id}.` };

  b.status = action;
  saveDb(db);

  if (action === 'Aprovado') {
    // envia para o cliente apenas agora
    const contato = b.contato;
    if (contato && contato.includes('@c.us')) {
      const companyKey = (b.company || 'bellarte');
      const details: any = db.config?.companyDetails?.[companyKey] || {};
      const tpl = db.config?.docTemplates?.[companyKey]?.budgetMessage ||
        '✅ *ORÇAMENTO APROVADO*\n\nCliente: {{CLIENT_NAME}}\nServiço: {{SERVICE}}\nValor: R$ {{VALUE}}\nData: {{DATE}}';
      const vars = {
        COMPANY_NAME: (companyKey === 'alfa' ? db.companies?.alfa : db.companies?.bellarte) || details.nome || '',
        COMPANY_CNPJ: details.cnpj || '',
        COMPANY_ADDRESS: details.endereco || '',
        COMPANY_PHONE: details.telefone || '',
        COMPANY_EMAIL: details.email || '',
        COMPANY_SITE: details.site || '',
        COMPANY_PIX: details.pix || '',
        CLIENT_NAME: b.cliente || '',
        CLIENT_PHONE: '',
        SERVICE: b.servico || '',
        VALUE: Number(b.valor || 0).toFixed(2),
        DATE: b.data || new Date().toLocaleDateString('pt-BR'),
        TEXT: ''
      };
      const msg = renderTemplate(tpl, vars).trim();
      try {
        // Envia PDF + mensagem (no celular fica perfeito)
        try {
          const pdfBuf = await generateBudgetPdfBuffer(db, b);
          const media = new MessageMedia('application/pdf', pdfBuf.toString('base64'), `orcamento-${b.id}.pdf`);
          await wwClient.sendMessage(contato, media, { caption: msg });
        } catch {
          // fallback: pelo menos texto
          await wwClient.sendMessage(contato, msg);
        }
      } catch (e: any) {
        addLog(`Falha ao enviar orçamento ao cliente: ${e?.message || e}`, 'sys');
      }
    }
    return { ok: true as const, reply: `✅ Aprovado. Enviado ao cliente (${b.contato}).` };
  }

  return { ok: true as const, reply: `🛑 Recusado. Orçamento ${id} marcado como recusado.` };
}

async function handleBudgetDecision(text: string) {
  const t = text.trim();
  const approve = /^aprovar\s+(\S+)/i.exec(t);
  const reject = /^recusar\s+(\S+)/i.exec(t);
  if (!approve && !reject) return { handled: false as const };
  const id = (approve?.[1] || reject?.[1] || '').trim();
  const action = approve ? 'Aprovado' : 'Recusado';
  const result = await applyBudgetDecision(id, action);
  return { handled: true as const, reply: result.reply };
}

wwClient.on('message', async (msg: any) => {
  // ignora grupos
  if (msg.from?.includes('@g.us')) return;

  const from = msg.from;
  const rawText = (msg.body || '').trim();

  // Loga sempre o tipo (ajuda a debugar mídia que antes "sumia")
  try {
    addLog(`IN_SIGNAL\n${new Date().toLocaleTimeString()}\nType: ${msg.type} | hasMedia: ${!!msg.hasMedia}`, 'sys');
  } catch {}

  // =========================
  // Mídia (áudio/imagem/doc)
  // =========================
  // Observação: em áudio (ptt) o body costuma vir vazio.
  // Se não tratarmos aqui, a mensagem "some" sem log/erro.
  if (msg.hasMedia) {
    try {
      const media = await msg.downloadMedia();
      const mimetype = media?.mimetype || '';
      const filename = media?.filename || '';

      // Áudio → transcrição (OpenAI) → passa texto para o Core
      if (mimetype.startsWith('audio/') || msg.type === 'ptt' || msg.type === 'audio') {
        if (!process.env.OPENAI_API_KEY) {
          await msg.reply('⚠️ Não consigo transcrever áudio sem OPENAI_API_KEY. Configure no painel (Cérebro IA).');
          return;
        }

        addLog(`Áudio recebido de ${from} (${mimetype || msg.type})`, 'sys');

        const ext = (mimetype.split('/')[1] || 'ogg').split(';')[0];
        const tempPath = path.join(os.tmpdir(), `klaus-audio-${Date.now()}.${ext}`);
        fs.writeFileSync(tempPath, Buffer.from(media.data, 'base64'));

        const transcript = await openai.audio.transcriptions.create({
          // modelo estável para STT
          model: 'whisper-1',
          file: fs.createReadStream(tempPath) as any,
        });

        try { fs.unlinkSync(tempPath); } catch {}

        const text = (transcript as any)?.text?.trim() || '';
        if (!text) {
          await msg.reply('⚠️ Recebi seu áudio, mas não consegui transcrever. Pode repetir com áudio mais curto?');
          return;
        }

        // segue fluxo normal (como se fosse texto)
        const isMaster = from === CESAR_NUMBER;
        addLog(`Msg(áudio→texto): ${from} (Master: ${isMaster})`, isMaster ? 'user' : 'sys');

        // hard commands só para master (aprovar/recusar etc.)
        if (isMaster) {
          const decision = await handleBudgetDecision(text);
          if (decision.handled) {
            await msg.reply(decision.reply);
            return;
          }
          if (text.toLowerCase().startsWith('klaus, mude para')) {
            const db = getDb();
            const lower = text.toLowerCase();
            if (lower.includes('alfa')) db.activeProfile = 'PROSPECTING_ALFA';
            else if (lower.includes('custom')) db.activeProfile = 'PROSPECTING_CUSTOM';
            else if (lower.includes('atendimento')) db.activeProfile = 'ATTENDANT';
            saveDb(db);
            await msg.reply(`✅ Perfil alterado para: ${db.activeProfile}. (Sessão mantida. Use o painel para limpar sessões.)`);
            return;
          }
        }

        const db = getDb();
        const sessionKey = `whatsapp:${from}`;
        const result = await runCoreAgent({
          sessionKey,
          db,
          channel: 'whatsapp',
          from,
          isMaster,
          text,
          wwClient,
        });

        await msg.reply(result.text || 'Ok.');
        addLog(`Klaus respondeu (áudio) a ${from}`, 'ia');
        return;
      }

      // Imagem → Core multimodal (OpenAI) com input_image
      if (mimetype.startsWith('image/')) {
        const isMaster = from === CESAR_NUMBER;
        const db = getDb();
        const sessionKey = `whatsapp:${from}`;
        const dataUrl = `data:${mimetype};base64,${media.data}`;
        const prompt = rawText || 'Descreva a imagem e me diga o que devo fazer a seguir.';

        addLog(`Imagem recebida de ${from} (${mimetype})`, 'sys');

        const result = await runCoreAgent({
          sessionKey,
          db,
          channel: 'whatsapp',
          from,
          isMaster,
          text: prompt,
          media: { kind: 'image', dataUrl },
          wwClient,
        });

        await msg.reply(result.text || 'Ok.');
        addLog(`Klaus respondeu (imagem) a ${from}`, 'ia');
        return;
      }

      // Documento/PDF/Outros: por enquanto confirma recebimento
      addLog(`Arquivo recebido de ${from}: ${filename || '(sem nome)'} (${mimetype || msg.type})`, 'sys');
      await msg.reply('📎 Recebi o arquivo. No momento eu processo *áudios (transcrição)* e *imagens*. Se quiser, mande uma foto do documento ou descreva o que precisa.');
      return;
    } catch (e: any) {
      addLog(`Erro processando mídia: ${e?.message || e}`, 'sys');
      // cai para tratamento de texto normal abaixo (se houver)
    }
  }

  const text = rawText;
  if (!text) return;

  const isMaster = from === CESAR_NUMBER;

  // hard commands
  if (isMaster) {
    const decision = await handleBudgetDecision(text);
    if (decision.handled) {
      await msg.reply(decision.reply);
      return;
    }

    // troca de perfil (sem limpar sessão automaticamente)
    if (text.toLowerCase().startsWith('klaus, mude para')) {
      const db = getDb();
      const lower = text.toLowerCase();
      if (lower.includes('alfa')) db.activeProfile = 'PROSPECTING_ALFA';
      else if (lower.includes('custom')) db.activeProfile = 'PROSPECTING_CUSTOM';
      else if (lower.includes('atendimento')) db.activeProfile = 'ATTENDANT';
      saveDb(db);
      await msg.reply(`✅ Perfil alterado para: ${db.activeProfile}. (Sessão mantida. Use o painel para limpar sessões.)`);
      return;
    }
  }

  addLog(`Msg: ${from} (Master: ${isMaster})`, isMaster ? 'user' : 'sys');

  const db = getDb();

  try {
    const sessionKey = `whatsapp:${from}`;
    const result = await runCoreAgent({
      sessionKey,
      db,
      channel: 'whatsapp',
      from,
      isMaster,
      text,
      wwClient,
    });

    if (result.text) {
      await msg.reply(result.text);
      addLog(`Klaus respondeu a ${from}`, 'ia');
    }
  } catch (e: any) {
    addLog(`Erro WhatsApp/Core: ${e?.message || e}`, 'sys');
  }
});

// =========================
// API
// =========================
app.get('/health', (req, res) => {
  res.json({ ok: true, status: 'up' });
});

app.get('/status', (req, res) =>
  res.json({
    ...currentState,
    lastDbUpdate,
    logs: activityLogs,
    activeProfile: getDb().activeProfile,
    sessions: coreSessions.size,
  }),
);

app.get('/api/system/data', (req, res) => res.json(getDb()));
app.post('/api/system/sync', (req, res) => {
  saveDb(req.body);
  res.json({ status: 'ok' });
});

// =========================
// Templates upload/list/download
// =========================
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, TEMPLATES_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '') || '.pdf';
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB
});

app.get('/api/templates/list', (req, res) => {
  const db = getDb();
  res.json({ ok: true, templates: db.templates || [] });
});

app.post('/api/templates/upload', upload.single('file'), (req, res) => {
  try {
    const company = String((req.body as any)?.company || 'bellarte');
    const docType = String((req.body as any)?.docType || 'other');
    const file = (req as any).file;
    if (!file) return res.status(400).json({ ok: false, error: 'Arquivo não enviado' });

    const db = getDb();
    const rec = {
      id: crypto.randomUUID(),
      company,
      docType,
      name: file.filename,
      filename: file.filename,
      originalName: file.originalname,
      mimetype: file.mimetype,
      size: file.size,
      uploadedAt: Date.now(),
    };
    db.templates = Array.isArray(db.templates) ? db.templates : [];
    db.templates.unshift(rec);
    saveDb(db);
    res.json({ ok: true, template: rec });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || String(e) });
  }
});

app.get('/api/templates/:id/download', (req, res) => {
  const db = getDb();
  const id = String(req.params.id);
  const tpl = (db.templates || []).find((t: any) => t.id === id);
  if (!tpl) return res.status(404).send('Not found');
  const filePath = path.join(TEMPLATES_DIR, tpl.filename);
  if (!fs.existsSync(filePath)) return res.status(404).send('File missing');
  res.download(filePath, tpl.originalName || tpl.filename);
});

// =========================
// Budgets download (PDF)
// =========================
app.get('/api/budgets/:id/pdf', async (req, res) => {
  const db = getDb();
  const id = String(req.params.id);
  const b = (db.budgets || []).find((x: any) => x.id === id);
  if (!b) return res.status(404).json({ ok: false, error: 'Orçamento não encontrado' });
  try {
    const pdf = await generateBudgetPdfBuffer(db, b);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="orcamento-${id}.pdf"`);
    res.send(pdf);
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || String(e) });
  }
});

// Aprovar/Recusar orçamento via Painel (mesma lógica do WhatsApp)
app.post('/api/budgets/decision', async (req, res) => {
  try {
    const { id, action } = req.body || {};
    if (!id || !action) return res.status(400).json({ ok: false, error: 'id/action obrigatórios' });
    if (action !== 'Aprovado' && action !== 'Recusado') return res.status(400).json({ ok: false, error: 'action inválido' });
    const result = await applyBudgetDecision(String(id), action);
    const db = getDb();
    res.json({ ok: result.ok, reply: result.reply, budgets: db.budgets });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || String(e) });
  }
});

// Dispatcher unificado (WhatsApp já usa internamente; painel/Jarvis usam via HTTP)
app.post('/api/ai/dispatch', async (req, res) => {
  try {
    const { channel, from, text, module } = req.body || {};
    if (!channel || !from || !text) {
      return res.status(400).json({ error: 'channel/from/text são obrigatórios' });
    }

    const db = getDb();
    const isMaster = String(from).includes('master') || from === CESAR_NUMBER;
    const sessionKey = `${channel}:${from}`;

    const result = await runCoreAgent({
      sessionKey,
      db,
      channel,
      from,
      isMaster,
      module,
      text,
    });

    res.json({ ok: true, text: result.text, didMutateDb: result.didMutateDb });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || String(e) });
  }
});

// WhatsApp controls
app.post('/api/system/restart-whatsapp', async (req, res) => {
  try {
    await wwClient.destroy();
    currentState.connected = false;
    currentState.status = 'restarting';
    setTimeout(() => {
      void safeInitializeWhatsApp();
    }, 400);
    res.json({ status: 'restarting' });
  } catch (e: any) {
    res.status(500).json({ error: e?.message || String(e) });
  }
});

app.post('/api/system/stop-whatsapp', async (req, res) => {
  try {
    await wwClient.destroy();
    currentState.connected = false;
    currentState.qr = null;
    currentState.status = 'stopped';
    res.json({ status: 'stopped' });
  } catch (e: any) {
    res.status(500).json({ error: e?.message || String(e) });
  }
});

app.post('/api/system/start-whatsapp', async (req, res) => {
  try {
    await safeInitializeWhatsApp();
    currentState.status = 'starting';
    res.json({ status: 'starting' });
  } catch (e: any) {
    res.status(500).json({ error: e?.message || String(e) });
  }
});

app.post('/api/system/clear-sessions', (req, res) => {
  coreSessions.clear();
  res.json({ ok: true, cleared: true });
});

// Atualiza chaves no .env e .env.local (Jarvis usa VITE_GEMINI_API_KEY; Core usa OPENAI_API_KEY)
app.get('/api/system/env', (req, res) => {
  res.json({
    openai: maskKey(process.env.OPENAI_API_KEY),
    gemini: maskKey(process.env.VITE_GEMINI_API_KEY || process.env.API_KEY),
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  });
});

app.post('/api/system/update-env', (req, res) => {
  const { openaiKey, geminiKey, openaiModel } = req.body || {};

  try {
    if (typeof openaiKey === 'string' && openaiKey.trim()) {
      upsertEnvValue(ENV_PATH, 'OPENAI_API_KEY', openaiKey.trim());
      process.env.OPENAI_API_KEY = openaiKey.trim();
      (openai as any).apiKey = openaiKey.trim();
    }

    if (typeof openaiModel === 'string' && openaiModel.trim()) {
      upsertEnvValue(ENV_PATH, 'OPENAI_MODEL', openaiModel.trim());
      process.env.OPENAI_MODEL = openaiModel.trim();
    }

    // Jarvis no browser: Vite lê .env.local e expõe VITE_*
    if (typeof geminiKey === 'string' && geminiKey.trim()) {
      upsertEnvValue(ENV_LOCAL_PATH, 'VITE_GEMINI_API_KEY', geminiKey.trim());
      process.env.VITE_GEMINI_API_KEY = geminiKey.trim();
    }

    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e?.message || String(e) });
  }
});

// Enviar mensagem manual do Dashboard
app.post('/api/whatsapp/send', async (req, res) => {
  const { to, message } = req.body;
  try {
    const chatId = String(to).includes('@c.us') ? to : `${to}@c.us`;
    await wwClient.sendMessage(chatId, message);
    addLog(`Msg Manual p/ ${to}: ${String(message).substring(0, 20)}...`, 'user');
    res.json({ status: 'ok' });
  } catch (e: any) {
    res.status(500).json({ error: e?.message || 'Erro ao enviar mensagem' });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 NEXUS BRIDGE (Core: OpenAI Responses | Jarvis: Gemini) ONLINE NA PORTA ${PORT}`);
});

// inicia WhatsApp
void safeInitializeWhatsApp();
