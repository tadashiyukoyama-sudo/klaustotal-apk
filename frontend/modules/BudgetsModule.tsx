import React from 'react';
import { useApp } from '../context/AppContext';

const BudgetsModule: React.FC = () => {
  const { budgets } = useApp();

  return (
    <section>
      <h2>Fluxo de Orçamentos 3.0</h2>
      <ul>
        {budgets.map((budget) => (
          <li key={budget.id}>
            {budget.cliente} - {budget.servico} - R$ {budget.valor.toFixed(2)} - {budget.status}
          </li>
        ))}
      </ul>
    </section>
  );
};

export default BudgetsModule;
