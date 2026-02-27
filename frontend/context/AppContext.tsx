import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export interface Budget {
  id: string;
  cliente: string;
  servico: string;
  valor: number;
  status: 'Pendente' | 'Aprovado' | 'Recusado';
  data: string;
}

interface AppState {
  budgets: Budget[];
  reload: () => Promise<void>;
}

const AppContext = createContext<AppState>({ budgets: [], reload: async () => {} });

export const AppProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [budgets, setBudgets] = useState<Budget[]>([]);

  const reload = async () => {
    const res = await fetch('http://localhost:3001/api/system/data');
    if (res.ok) {
      const data = await res.json();
      setBudgets(data.budgets || []);
    }
  };

  useEffect(() => {
    void reload();
  }, []);

  const value = useMemo(() => ({ budgets, reload }), [budgets]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  return useContext(AppContext);
}
