import React, { useState } from 'react';
import { ModuleType } from './types';
import Sidebar from './components/Sidebar';
import DashboardModule from './DashboardModule';
import IAConfigModule from './IAConfigModule';
import ClientsModule from './ClientsModule';
import FinanceModule from './FinanceModule';
import BudgetsModule from './BudgetsModule';
import ModelsModule from './ModelsModule';
import WhatsAppModule from './WhatsAppModule';
import VoiceModule from './VoiceModule';
import { AppProvider } from './context/AppContext';

const AppContent: React.FC = () => {
  const [activeModule, setActiveModule] = useState<ModuleType>(ModuleType.DASHBOARD);
  
  const renderModule = () => {
    switch (activeModule) {
      case ModuleType.DASHBOARD: return <DashboardModule />;
      case ModuleType.IA_CONFIG: return <IAConfigModule />;
      case ModuleType.CLIENTS: return <ClientsModule />;
      case ModuleType.BUDGETS: return <BudgetsModule />;
      case ModuleType.FINANCE: return <FinanceModule />;
      case ModuleType.MODELS: return <ModelsModule />;
      case ModuleType.WHATSAPP: return <WhatsAppModule />;
      case ModuleType.VOICE: return <VoiceModule />;
      default: return <DashboardModule />;
    }
  };

  return (
    <div className="flex h-screen bg-slate-950 text-slate-100 overflow-hidden font-sans">
      <Sidebar activeModule={activeModule} setActiveModule={setActiveModule} />
      <main className="flex-1 overflow-y-auto p-8 relative">
        <div className="max-w-6xl mx-auto animate-fadeIn">
          {renderModule()}
        </div>
      </main>
    </div>
  );
};

const App: React.FC = () => (
  <AppProvider>
    <AppContent />
  </AppProvider>
);

export default App;