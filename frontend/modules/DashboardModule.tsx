import React from 'react';
import { useApp } from '../context/AppContext';

const DashboardModule: React.FC = () => {
  const { budgets } = useApp();
  const pending = budgets.filter((item) => item.status === 'Pendente').length;

  return (
    <section>
      <h1>Klaus OS 3.0 Release</h1>
      <p>Orçamentos totais: {budgets.length}</p>
      <p>Pendentes: {pending}</p>
    </section>
  );
};

export default DashboardModule;
