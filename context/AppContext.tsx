import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback, useRef } from 'react';
import { IAConfig, Client, Transaction, SystemStatus, Budget, AgendaEvent, CompanyNames, IAProfile } from '../types';
import { apiService } from '../services/apiService';
import { resetKlausMemory } from '../services/geminiService';

interface AppContextType {
  config: IAConfig;
  setConfig: (config: IAConfig) => void;
  activeProfile: IAProfile;
  setActiveProfile: (p: IAProfile) => void;
  companies: CompanyNames;
  setCompanies: (c: CompanyNames) => void;
  clients: Client[];
  setClients: (clients: Client[]) => void;
  transactions: Transaction[];
  setTransactions: (transactions: Transaction[]) => void;
  budgets: Budget[];
  setBudgets: (budgets: Budget[]) => void;
  agenda: AgendaEvent[];
  setAgenda: (a: AgendaEvent[]) => void;
  status: SystemStatus;
  setStatus: (status: SystemStatus) => void;
  isSyncing: boolean;
  executeAction: (name: string, args: any) => Promise<void>;
  syncAll: (partial?: Partial<{
    config: IAConfig;
    activeProfile: IAProfile;
    companies: CompanyNames;
    clients: Client[];
    transactions: Transaction[];
    budgets: Budget[];
    agenda: AgendaEvent[];
  }>) => Promise<void>;
  refreshData: () => Promise<void>;
  resetSession: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [isSyncing, setIsSyncing] = useState(false);
  const [activeProfile, setActiveProfile] = useState<IAProfile>(IAProfile.PROSPECTING_ALFA);
  const [companies, setCompanies] = useState<CompanyNames>({
    bellarte: 'Bellarte Pinturas',
    alfa: 'Alfa DDT',
    personal: 'Vida Pessoal'
  });
  const [config, setConfig] = useState<IAConfig>({
    model: 'gemini-3-flash-preview',
    temperature: 0.7,
    klausPrompt: 'Yukoyama Engine: Controle Total para César.',
    prospectingAlfaPrompt: 'Prospecção AlfaDDT: Abordagem agressiva 89.90.',
    prospectingCustomPrompt: 'Perfil de Prospecção Customizável.',
    attendantPrompt: 'Suporte focado na satisfação do cliente.',
    companyDetails: {
      bellarte: { nome: 'Bellarte Pinturas', telefone: '11 96124-0197' },
      alfa: { nome: 'Alfa DDT', telefone: '11 97503-7750' },
      personal: { nome: 'Vida Pessoal' }
    },
    docTemplates: {
      bellarte: {
        budgetMessage:
`🧾 *ORÇAMENTO — {{COMPANY_NAME}}*

Cliente: {{CLIENT_NAME}}
Serviço: {{SERVICE}}
Valor: R$ {{VALUE}}
Data: {{DATE}}

{{COMPANY_PHONE}}
{{COMPANY_EMAIL}}`,
        proposal:
`PROPOSTA COMERCIAL — {{COMPANY_NAME}}

DADOS DA EMPRESA
Nome: {{COMPANY_NAME}}
CNPJ: {{COMPANY_CNPJ}}
Endereço: {{COMPANY_ADDRESS}}
Telefone: {{COMPANY_PHONE}}
E-mail: {{COMPANY_EMAIL}}

DADOS DO CLIENTE
Cliente: {{CLIENT_NAME}}
Contato: {{CLIENT_PHONE}}

SERVIÇO
{{SERVICE}}

VALOR
R$ {{VALUE}}

CONDIÇÕES
- Validade: 7 dias
- Forma de pagamento: a combinar

Data: {{DATE}}`,
      },
      alfa: {
        budgetMessage:
`🧾 *ORÇAMENTO — {{COMPANY_NAME}}*

Cliente: {{CLIENT_NAME}}
Serviço: {{SERVICE}}
Valor: R$ {{VALUE}}
Data: {{DATE}}

Atendimento 24h
{{COMPANY_PHONE}}`,
        proposal:
`PROPOSTA COMERCIAL — {{COMPANY_NAME}}

EMPRESA
{{COMPANY_NAME}}
CNPJ: {{COMPANY_CNPJ}}
Contato: {{COMPANY_PHONE}}

CLIENTE
{{CLIENT_NAME}} ({{CLIENT_PHONE}})

SERVIÇO
{{SERVICE}}

VALOR
R$ {{VALUE}}

Data: {{DATE}}`,
      },
      personal: {
        budgetMessage: `{{TEXT}}`,
        proposal: `{{TEXT}}`
      }
    }
  });

  const [clients, setClients] = useState<Client[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [agenda, setAgenda] = useState<AgendaEvent[]>([]);
  const [status, setStatus] = useState<SystemStatus>({
    server: 'error', database: 'ok', ia: 'ok', whatsapp: 'disconnected'
  });

  const autosaveTimerRef = useRef<number | null>(null);

  const refreshData = useCallback(async () => {
    const data = await apiService.fetchAllData();
    if (data) {
      if (data.config && Object.keys(data.config).length > 0) setConfig(data.config);
      if (data.companies) setCompanies(data.companies);
      if (data.activeProfile) setActiveProfile(data.activeProfile);
      setClients(data.clients || []);
      setTransactions(data.transactions || []);
      setBudgets(data.budgets || []);
      setAgenda(data.agenda || []);
    }
  }, []);

  const syncAll = useCallback(async (partial?: Partial<{
    config: IAConfig;
    activeProfile: IAProfile;
    companies: CompanyNames;
    clients: Client[];
    transactions: Transaction[];
    budgets: Budget[];
    agenda: AgendaEvent[];
  }>) => {
    const payload = {
      config: partial?.config ?? config,
      activeProfile: partial?.activeProfile ?? activeProfile,
      companies: partial?.companies ?? companies,
      clients: partial?.clients ?? clients,
      transactions: partial?.transactions ?? transactions,
      budgets: partial?.budgets ?? budgets,
      agenda: partial?.agenda ?? agenda,
    };

    setIsSyncing(true);
    await apiService.syncData(payload);
    setIsSyncing(false);

    if (partial?.config) setConfig(partial.config);
    if (partial?.activeProfile) setActiveProfile(partial.activeProfile);
    if (partial?.companies) setCompanies(partial.companies);
    if (partial?.clients) setClients(partial.clients);
    if (partial?.transactions) setTransactions(partial.transactions);
    if (partial?.budgets) setBudgets(partial.budgets);
    if (partial?.agenda) setAgenda(partial.agenda);
  }, [config, activeProfile, companies, clients, transactions, budgets, agenda]);

  useEffect(() => {
    let lastUpdate = 0;
    const check = async () => {
      try {
        const res = await fetch('http://localhost:3001/status');
        if (res.ok) {
          const remoteStatus = await res.json();
          setStatus(prev => ({
            ...prev,
            server: 'ok',
            whatsapp: remoteStatus.connected ? 'connected' : remoteStatus.qr ? 'connecting' : 'disconnected'
          }));
          if (remoteStatus.lastDbUpdate > lastUpdate) {
            await refreshData();
            lastUpdate = remoteStatus.lastDbUpdate;
          }
        }
      } catch (e) {
        setStatus(prev => ({ ...prev, server: 'error', whatsapp: 'disconnected' }));
      }
    };
    const timer = setInterval(check, 3000);
    check();
    return () => clearInterval(timer);
  }, [refreshData]);

  const handleSetProfile = (p: IAProfile) => setActiveProfile(p);

  const executeAction = useCallback(async (name: string, args: any) => {
    if (name === 'add_client') {
      const uClients = [...clients, { ...args, id: Date.now().toString(), status: args?.status || 'Lead' }];
      await syncAll({ clients: uClients });
      setClients(uClients);
      return;
    }

    if (name === 'add_transaction') {
      const uTransactions = [{ ...args, id: Date.now().toString(), status: args?.status || 'Pendente' }, ...transactions];
      await syncAll({ transactions: uTransactions });
      setTransactions(uTransactions);
      return;
    }

    if (name === 'add_budget') {
      const uBudgets = [...budgets, { ...args, id: Date.now().toString(), data: new Date().toISOString().split('T')[0], status: 'Pendente' }];
      await syncAll({ budgets: uBudgets });
      setBudgets(uBudgets);
      return;
    }

    if (name === 'add_event') {
      const uAgenda = [...agenda, { ...args, id: Date.now().toString(), reminderSent: false }];
      await syncAll({ agenda: uAgenda });
      setAgenda(uAgenda);
      return;
    }
  }, [clients, transactions, budgets, agenda, syncAll]);

  useEffect(() => {
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => {
      syncAll().catch(() => {
        // silencioso
      });
    }, 700);
    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, [config, companies, activeProfile, syncAll]);

  return (
    <AppContext.Provider value={{
      config, setConfig, activeProfile, setActiveProfile: handleSetProfile, companies, setCompanies,
      clients, setClients, transactions, setTransactions, budgets, setBudgets,
      agenda, setAgenda, status, setStatus, isSyncing, executeAction, syncAll, refreshData, resetSession: resetKlausMemory
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp deve ser usado dentro de AppProvider');
  return context;
};
