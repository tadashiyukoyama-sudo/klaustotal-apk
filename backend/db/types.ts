export type BudgetStatus = 'Pendente' | 'Aprovado' | 'Recusado';

export interface Budget {
  id: string;
  cliente: string;
  contato?: string;
  servico: string;
  valor: number;
  data: string;
  status: BudgetStatus;
  company: 'bellarte' | 'alfa' | 'personal';
}

export interface DbSchema {
  budgets: Budget[];
  transactions: Array<Record<string, unknown>>;
  clients: Array<Record<string, unknown>>;
  config: {
    openAIApiKey?: string;
    masterJid: string;
  };
}
