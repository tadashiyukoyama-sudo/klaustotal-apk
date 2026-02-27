import React, { useState } from 'react';
import { useApp } from './context/AppContext';

const BudgetsModule: React.FC = () => {
  const { budgets, setBudgets, executeAction, syncAll } = useApp();
  const [filter, setFilter] = useState<'Todos' | 'Pendente' | 'Aprovado' | 'Recusado'>('Todos');

  const filteredBudgets = budgets.filter(b => filter === 'Todos' || b.status === filter);

  const updateStatus = async (id: string, status: 'Aprovado' | 'Recusado') => {
    let updatedBudgets = budgets;

    // Decisão oficial fica no servidor (ele também envia ao cliente quando aprovado)
    const res = await fetch('http://localhost:3001/api/budgets/decision', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, action: status })
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.budgets)) {
        updatedBudgets = data.budgets;
        setBudgets(data.budgets);
        await syncAll({ budgets: data.budgets });
      }
    }

    // Se aprovado, registra uma transação "Receber" (painel)
    if (status === 'Aprovado') {
      const budget = updatedBudgets.find((b: any) => b.id === id);
      if (budget) {
        await executeAction('add_transaction', {
          tipo: 'Receber',
          valor: budget.valor,
          descricao: `Orçamento Aprovado: ${budget.servico}`,
          empresa: budget.company || 'Geral',
          status: 'Pendente'
        });
      }
    }
  };

  const downloadBudgetPdf = (id: string) => {
    // download direto do servidor
    const url = `http://localhost:3001/api/budgets/${encodeURIComponent(id)}/pdf`;
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noreferrer';
    a.click();
  };

  const downloadBudgetsJson = () => {
    const blob = new Blob([JSON.stringify(budgets, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `budgets-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-10 animate-fadeIn pb-20">
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-8">
        <div>
          <h2 className="text-5xl font-black text-white italic tracking-tighter uppercase leading-none">
            Pipeline <span className="text-blue-500 font-extralight not-italic">Budgets</span>
          </h2>
          <p className="text-slate-500 text-[10px] font-black uppercase tracking-[0.4em] mt-2">Gestão de Propostas Geradas por IA</p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={downloadBudgetsJson}
            className="px-6 py-3 bg-slate-900 border border-slate-800 hover:border-blue-500/40 text-slate-200 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all"
          >
            Baixar JSON
          </button>

          <div className="flex bg-slate-900 p-1.5 rounded-2xl border border-slate-800">
          {['Todos', 'Pendente', 'Aprovado', 'Recusado'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f as any)}
              className={`px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                filter === f ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              {f}
            </button>
          ))}
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6">
        {filteredBudgets.length === 0 ? (
          <div className="bg-slate-900/50 border border-slate-800 rounded-[3rem] p-20 text-center opacity-30">
            <span className="text-8xl block mb-6">📂</span>
            <p className="text-sm font-black uppercase tracking-[0.3em]">Nenhum orçamento encontrado</p>
          </div>
        ) : (
          filteredBudgets.map((b) => (
            <div key={b.id} className="group bg-slate-900 border border-slate-800 p-8 rounded-[2.5rem] shadow-xl hover:border-blue-500/30 transition-all flex flex-col md:flex-row justify-between items-center gap-8">
              <div className="flex items-center gap-8 w-full md:w-auto">
                <div className={`w-16 h-16 rounded-[1.5rem] flex items-center justify-center text-2xl shadow-lg ${
                  b.status === 'Aprovado' ? 'bg-emerald-500/10 text-emerald-500' : 
                  b.status === 'Recusado' ? 'bg-rose-500/10 text-rose-500' : 'bg-blue-500/10 text-blue-500'
                }`}>
                  {b.status === 'Aprovado' ? '✅' : b.status === 'Recusado' ? '❌' : '⏳'}
                </div>
                <div>
                  <h3 className="text-xl font-black text-white tracking-tight">{b.cliente}</h3>
                  <p className="text-xs text-slate-500 uppercase font-bold tracking-widest">{b.servico}</p>
                  <p className="text-[10px] text-slate-600 font-mono mt-1">{b.contato} // {b.data}</p>
                </div>
              </div>

              <div className="text-center md:text-right">
                <p className="text-3xl font-mono font-black text-white tracking-tighter">
                  R$ {b.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </p>
                <div className={`text-[9px] font-black uppercase tracking-[0.2em] mt-2 ${
                  b.status === 'Aprovado' ? 'text-emerald-500' : 
                  b.status === 'Recusado' ? 'text-rose-500' : 'text-blue-400'
                }`}>
                  Status: {b.status}
                </div>
              </div>

              <div className="flex gap-3 w-full md:w-auto">
                <button
                  onClick={() => downloadBudgetPdf(b.id)}
                  className="flex-1 md:flex-none px-8 py-4 bg-slate-800 hover:bg-slate-700 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all"
                >
                  Baixar PDF
                </button>

                {b.status === 'Pendente' && (
                  <>
                  <button 
                    onClick={() => updateStatus(b.id, 'Aprovado')}
                    className="flex-1 md:flex-none px-8 py-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all shadow-xl shadow-emerald-900/20"
                  >
                    Aprovar
                  </button>
                  <button 
                    onClick={() => updateStatus(b.id, 'Recusado')}
                    className="flex-1 md:flex-none px-8 py-4 bg-slate-800 hover:bg-rose-600 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all"
                  >
                    Recusar
                  </button>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default BudgetsModule;
