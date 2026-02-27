import crypto from 'node:crypto';
import { Budget, DbSchema } from '../db/types';

export function addBudget(db: DbSchema, payload: Pick<Budget, 'cliente' | 'servico' | 'valor'> & Partial<Budget>) {
  const created: Budget = {
    id: crypto.randomUUID(),
    cliente: payload.cliente,
    contato: payload.contato || '',
    servico: payload.servico,
    valor: Number(payload.valor || 0),
    data: new Date().toISOString(),
    status: 'Pendente',
    company: payload.company || 'bellarte',
  };

  db.budgets.unshift(created);
  const summary = `Orçamento criado para ${created.cliente}, serviço ${created.servico}, valor R$ ${created.valor.toFixed(2)}.`;

  return { budget: created, summary };
}
