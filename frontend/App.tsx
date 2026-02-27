import React, { useState } from 'react';
import { AppProvider } from './context/AppContext';
import DashboardModule from './modules/DashboardModule';
import BudgetsModule from './modules/BudgetsModule';

type Screen = 'dashboard' | 'budgets';

const AppContent: React.FC = () => {
  const [screen, setScreen] = useState<Screen>('dashboard');

  return (
    <main style={{ padding: 24, fontFamily: 'Arial, sans-serif' }}>
      <h1>Klaus 3.0</h1>
      <div style={{ display: 'flex', gap: 12, marginBottom: 24 }}>
        <button onClick={() => setScreen('dashboard')}>Dashboard</button>
        <button onClick={() => setScreen('budgets')}>Orçamentos</button>
      </div>
      {screen === 'dashboard' ? <DashboardModule /> : <BudgetsModule />}
    </main>
  );
};

const App: React.FC = () => (
  <AppProvider>
    <AppContent />
  </AppProvider>
);

export default App;
