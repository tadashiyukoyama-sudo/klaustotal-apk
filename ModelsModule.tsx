
import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Client } from '../../types';

interface DocumentTemplate {
  id: string;
  title: string;
  category: 'Comercial' | 'Jurídico' | 'WhatsApp';
  icon: string;
  templateKey: 'proposal' | 'contract' | 'budgetMessage';
  color: string;
}

const ModelsModule: React.FC = () => {
  const { clients, config, companies } = useApp();
  const [selectedTemplate, setSelectedTemplate] = useState<DocumentTemplate | null>(null);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [context, setContext] = useState('');
  const [generatedText, setGeneratedText] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

  const templates: DocumentTemplate[] = [
    { id: 'proposal', title: 'Proposta / Orçamento (Modelo)', category: 'Comercial', icon: '📄', color: 'text-amber-500', templateKey: 'proposal' },
    { id: 'contract', title: 'Contrato (Modelo)', category: 'Jurídico', icon: '🛡️', color: 'text-blue-500', templateKey: 'contract' },
    { id: 'wa', title: 'Mensagem WhatsApp (Orçamento)', category: 'WhatsApp', icon: '💬', color: 'text-emerald-500', templateKey: 'budgetMessage' },
  ];

  const renderTemplate = (tpl: string, vars: Record<string, string>) => {
    let out = tpl || '';
    for (const [k, v] of Object.entries(vars)) {
      out = out.replaceAll(`{{${k}}}`, v ?? '');
    }
    // limpa placeholders restantes
    out = out.replace(/\{\{[^}]+\}\}/g, '');
    return out;
  };

  const handleGenerateDocument = async () => {
    if (!selectedTemplate) return;
    setIsGenerating(true);
    try {
      const companyKey = (() => {
        const emp = (selectedClient?.empresa || '').toLowerCase();
        if (emp.includes('alfa') || emp.includes((companies.alfa || '').toLowerCase())) return 'alfa';
        if (emp.includes('bellarte') || emp.includes((companies.bellarte || '').toLowerCase())) return 'bellarte';
        return 'bellarte';
      })();

      const details: any = (config.companyDetails as any)?.[companyKey] || {};
      const docTpl: any = (config.docTemplates as any)?.[companyKey] || {};
      const tpl = docTpl[selectedTemplate.templateKey] || '';

      const vars = {
        COMPANY_NAME: (companyKey === 'alfa' ? companies.alfa : companies.bellarte) || details.nome || '',
        COMPANY_CNPJ: details.cnpj || '',
        COMPANY_ADDRESS: details.endereco || '',
        COMPANY_PHONE: details.telefone || '',
        COMPANY_EMAIL: details.email || '',
        COMPANY_SITE: details.site || '',
        COMPANY_PIX: details.pix || '',
        CLIENT_NAME: selectedClient?.nome || '',
        CLIENT_PHONE: selectedClient?.telefone || '',
        SERVICE: context || '(descreva o serviço)',
        VALUE: '',
        DATE: new Date().toLocaleDateString('pt-BR'),
        TEXT: context || ''
      } as Record<string, string>;

      const rendered = renderTemplate(tpl, vars).trim();
      setGeneratedText(rendered || '⚠️ Template vazio. Vá em Cérebro IA → Modelos de Documentos e configure.');
    } finally {
      setIsGenerating(false);
    }
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(generatedText);
    alert('Conteúdo copiado para a área de transferência!');
  };

  return (
    <div className="space-y-8 animate-fadeIn pb-20">
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-4xl font-black tracking-tighter text-white">DOC <span className="text-amber-500 text-3xl">STUDIO</span></h2>
          <p className="text-slate-400 text-sm font-medium">Fábrica de Inteligência em Documentos e Propostas</p>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Painel de Configuração (Esquerda) */}
        <div className="lg:col-span-4 space-y-6">
          <section className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
            <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-amber-500 rounded-full"></span>
              Parâmetros de Geração
            </h3>
            
            <div className="space-y-5">
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-slate-400 uppercase ml-1">Vincular Cliente CRM</label>
                <select 
                  onChange={(e) => setSelectedClient(clients.find(c => c.id === e.target.value) || null)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 text-sm text-slate-300 outline-none focus:border-amber-500 transition-all appearance-none cursor-pointer"
                >
                  <option value="">-- Selecione o Prospect --</option>
                  {clients.map(c => <option key={c.id} value={c.id}>{c.nome} ({c.empresa})</option>)}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-bold text-slate-400 uppercase ml-1">Template Estratégico</label>
                <div className="grid grid-cols-1 gap-2">
                  {templates.map(t => (
                    <button 
                      key={t.id}
                      onClick={() => setSelectedTemplate(t)}
                      className={`flex items-center gap-3 p-4 rounded-xl border text-left transition-all ${
                        selectedTemplate?.id === t.id 
                          ? 'bg-amber-500/10 border-amber-500/50' 
                          : 'bg-slate-950/50 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <span className="text-xl">{t.icon}</span>
                      <div>
                        <p className={`text-xs font-black uppercase ${selectedTemplate?.id === t.id ? 'text-amber-500' : 'text-slate-300'}`}>
                          {t.title}
                        </p>
                        <p className="text-[9px] text-slate-500 font-bold uppercase tracking-tighter">{t.category}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-bold text-slate-400 uppercase ml-1">Contexto Customizado (Prompt)</label>
                <textarea 
                  placeholder="Ex: Ofereça 5% de desconto para pagamento via PIX..."
                  value={context}
                  onChange={(e) => setContext(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs text-slate-300 outline-none focus:border-amber-500 transition-all h-24 resize-none"
                />
              </div>

              <button
                onClick={handleGenerateDocument}
                disabled={!selectedTemplate || isGenerating}
                className="w-full py-4 bg-amber-600 hover:bg-amber-500 text-white rounded-2xl font-black text-xs uppercase tracking-[0.2em] shadow-xl shadow-amber-900/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed group overflow-hidden relative"
              >
                <span className="relative z-10">{isGenerating ? 'PROCESSANDO REDAÇÃO...' : 'GERAR CONTEÚDO ✨'}</span>
                {isGenerating && (
                  <div className="absolute inset-0 bg-amber-400/20 animate-pulse"></div>
                )}
              </button>
            </div>
          </section>
        </div>

        {/* Pré-visualização do Documento (Direita) */}
        <div className="lg:col-span-8">
          <div className="bg-white text-slate-900 rounded-[2rem] shadow-2xl min-h-[800px] flex flex-col overflow-hidden border border-slate-200">
            {/* Header da Folha */}
            <div className="bg-slate-50 border-b border-slate-200 p-6 flex justify-between items-center">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 bg-slate-900 rounded-xl flex items-center justify-center text-white font-black text-xl">K</div>
                <div>
                  <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Documento Gerado via IA</h4>
                  <p className="text-xs font-bold text-slate-600 font-mono">ID: {Math.random().toString(36).substr(2, 9).toUpperCase()}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <button 
                  onClick={copyToClipboard}
                  className="p-3 bg-slate-200 hover:bg-slate-300 rounded-xl transition-all"
                  title="Copiar Texto"
                >
                  📋
                </button>
                <button 
                  onClick={() => window.print()}
                  className="p-3 bg-slate-200 hover:bg-slate-300 rounded-xl transition-all"
                  title="Imprimir / Salvar PDF"
                >
                  🖨️
                </button>
              </div>
            </div>

            {/* Corpo do Documento */}
            <div className="flex-1 p-12 sm:p-20 font-serif relative overflow-hidden">
              {isGenerating ? (
                <div className="h-full flex flex-col items-center justify-center gap-4 text-slate-400">
                  <div className="w-12 h-12 border-4 border-amber-500 border-t-transparent rounded-full animate-spin"></div>
                  <p className="font-sans text-[10px] font-black uppercase tracking-[0.4em] animate-pulse">Agente Klaus Redigindo...</p>
                </div>
              ) : generatedText ? (
                <div className="animate-fadeIn animate-duration-1000">
                   <div className="mb-12 border-b-2 border-slate-900 pb-4 inline-block">
                    <h1 className="text-3xl font-black uppercase tracking-tight">{selectedTemplate?.title}</h1>
                  </div>
                  <div className="prose prose-slate max-w-none">
                    <p className="text-lg leading-[1.8] whitespace-pre-wrap text-slate-800">
                      {generatedText}
                    </p>
                  </div>
                  <div className="mt-20 pt-8 border-t border-slate-200 flex justify-between items-end">
                    <div className="text-[10px] font-sans font-bold text-slate-400 uppercase">
                      Gerado em {new Date().toLocaleDateString('pt-BR')} <br />
                      Sincronizado com CRM de {selectedClient?.nome || 'Lead Externo'}
                    </div>
                    <div className="w-32 h-12 border-b border-slate-900"></div>
                  </div>
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center opacity-20 select-none">
                  <div className="text-9xl mb-4">🖋️</div>
                  <h3 className="text-4xl font-black uppercase tracking-tighter">Document Studio</h3>
                  <p className="text-sm font-sans mt-2">Selecione um cliente e um template para começar.</p>
                </div>
              )}
              
              {/* Marca d'água sutil */}
              <div className="absolute bottom-10 right-10 pointer-events-none opacity-[0.03] select-none">
                <h1 className="text-8xl font-black font-sans -rotate-12">KLAUS OS</h1>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ModelsModule;
