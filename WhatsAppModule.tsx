
import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { askKlaus } from '../../services/geminiService';

const WhatsAppModule: React.FC = () => {
  const { status, executeAction } = useApp();
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [nexusStatus, setNexusStatus] = useState('offline');
  const [logs, setLogs] = useState<{msg: string, type: 'ia' | 'sys' | 'user', time: string}[]>([]);
  const [terminalInput, setTerminalInput] = useState('');
  const [directMsg, setDirectMsg] = useState({ to: '', text: '' });
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeSessions, setActiveSessions] = useState(0);
  
  const scrollRef = useRef<HTMLDivElement>(null);

  const fetchStatus = async () => {
    try {
      const res = await fetch('http://localhost:3001/status');
      if (res.ok) {
        const data = await res.json();
        setNexusStatus(data.status);
        setLogs(data.logs || []);
        setActiveSessions(data.sessions || 0);
        if (data.qr) setQrCode(data.qr);
        else setQrCode(null);
      } else {
        setNexusStatus('offline');
      }
    } catch (e) {
      setNexusStatus('offline');
    }
  };

  useEffect(() => {
    const timer = setInterval(fetchStatus, 3000);
    fetchStatus();
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [logs]);

  const handleTerminalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!terminalInput || isProcessing) return;
    setIsProcessing(true);
    await askKlaus('Nexus Command', terminalInput, "Você é o controlador do Nexus Bridge.", (name, args) => executeAction(name, args));
    setTerminalInput('');
    setIsProcessing(false);
  };

  const sendDirectMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directMsg.to || !directMsg.text) return;
    try {
      const res = await fetch('http://localhost:3001/api/whatsapp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: directMsg.to, message: directMsg.text })
      });
      if (res.ok) {
        setDirectMsg({ ...directMsg, text: '' });
        alert('Mensagem enviada via Nexus Bridge!');
      }
    } catch (e) {
      alert('Erro ao disparar mensagem.');
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn pb-20">
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <h2 className="text-5xl font-black text-white italic tracking-tighter uppercase leading-none">
            Nexus <span className="text-emerald-500 font-extralight not-italic">Bridge</span>
          </h2>
          <p className="text-slate-500 text-[10px] font-black uppercase tracking-[0.4em] mt-2">LOCAL COMMUNICATIONS GATEWAY & AI PARSER</p>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="hidden sm:flex px-6 py-3 bg-slate-900/50 border border-slate-800 rounded-2xl items-center gap-4">
            <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Atividade</span>
            <span className="text-xl font-mono font-bold text-emerald-500">{activeSessions}</span>
          </div>
          <div className={`flex items-center gap-4 px-8 py-4 rounded-[2rem] border ${nexusStatus === 'connected' ? 'bg-emerald-500/5 border-emerald-500/30' : 'bg-slate-900 border-slate-800'}`}>
            <div className={`w-2.5 h-2.5 rounded-full ${nexusStatus === 'connected' ? 'bg-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.8)] animate-pulse' : 'bg-rose-500 shadow-[0_0_15px_rgba(244,63,94,0.5)]'}`}></div>
            <span className={`text-[11px] font-black uppercase tracking-[0.2em] ${nexusStatus === 'connected' ? 'text-emerald-400' : 'text-rose-400'}`}>
              {nexusStatus === 'connected' ? 'ONLINE' : 'DISCONNECTED'}
            </span>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Terminal de Logs */}
        <div className="lg:col-span-8 bg-slate-950 border border-slate-800/50 rounded-[3rem] h-[600px] flex flex-col shadow-2xl relative overflow-hidden">
          <div className="p-8 border-b border-slate-900 bg-slate-950/80 flex justify-between items-center backdrop-blur-md">
            <h3 className="text-[10px] font-black uppercase text-slate-500 tracking-[0.3em]">Fluxo de Telemetria Klaus</h3>
            <span className="text-[9px] font-mono text-emerald-500">AES-256 ACTIVE</span>
          </div>
          <div className="flex-1 overflow-y-auto p-8 space-y-4 scrollbar-hide flex flex-col-reverse" ref={scrollRef}>
            {logs.map((log, i) => (
              <div key={i} className={`p-4 rounded-2xl border ${
                log.type === 'ia' ? 'bg-emerald-500/5 border-emerald-500/10' : 
                log.type === 'user' ? 'bg-blue-500/5 border-blue-500/10' : 'bg-slate-900/50 border-slate-800'
              }`}>
                <div className="flex justify-between mb-2">
                  <span className={`text-[8px] font-black uppercase tracking-widest ${log.type === 'ia' ? 'text-emerald-500' : 'text-slate-500'}`}>
                    {log.type === 'ia' ? 'KLAUS_THINK' : log.type === 'user' ? 'IN_SIGNAL' : 'SYS_EVENT'}
                  </span>
                  <span className="text-[8px] font-mono text-slate-700">{log.time}</span>
                </div>
                <p className="text-xs font-mono text-slate-300 leading-relaxed">{log.msg}</p>
              </div>
            ))}
          </div>
          <form onSubmit={handleTerminalSubmit} className="p-6 bg-slate-950 border-t border-slate-900">
             <input 
               type="text" 
               value={terminalInput}
               onChange={e => setTerminalInput(e.target.value)}
               placeholder="Comando manual para o Klaus... (ex: Quem é o cliente X?)"
               className="w-full bg-slate-900 border border-slate-800 rounded-xl py-4 px-6 text-emerald-400 font-mono text-sm outline-none focus:border-emerald-500/50"
             />
          </form>
        </div>

        {/* Sidebar de Ações / QR Code */}
        <div className="lg:col-span-4 space-y-8">
          {nexusStatus === 'connected' ? (
            <div className="bg-slate-900 border border-slate-800 rounded-[3rem] p-10 shadow-2xl space-y-8">
              <h3 className="text-xs font-black uppercase tracking-[0.3em] text-emerald-500 mb-6 italic">Nexus Active</h3>
              
              {/* Transmissão Direta */}
              <form onSubmit={sendDirectMessage} className="space-y-4">
                <label className="text-[10px] font-black text-slate-500 uppercase ml-1">Disparo Direto (Número)</label>
                <input 
                  type="text"
                  placeholder="5511999999999"
                  value={directMsg.to}
                  onChange={e => setDirectMsg({...directMsg, to: e.target.value})}
                  className="w-full bg-slate-950 border border-slate-800 rounded-2xl p-4 text-xs text-white outline-none focus:border-emerald-500"
                />
                <textarea 
                  placeholder="Mensagem..."
                  value={directMsg.text}
                  onChange={e => setDirectMsg({...directMsg, text: e.target.value})}
                  className="w-full bg-slate-950 border border-slate-800 rounded-2xl p-4 text-xs text-white outline-none focus:border-emerald-500 h-24 resize-none"
                />
                <button type="submit" className="w-full py-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-xl transition-all">
                  Enviar Mensagem ⚡
                </button>
              </form>
              
              <div className="h-px bg-slate-800 my-8"></div>
              
              <button 
                onClick={() => fetch('http://localhost:3001/api/system/restart-whatsapp', { method: 'POST' })}
                className="w-full py-4 bg-slate-800 hover:bg-rose-900/30 hover:text-rose-500 text-slate-400 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all border border-slate-700"
              >
                Resetar Conexão
              </button>

              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => fetch('http://localhost:3001/api/system/stop-whatsapp', { method: 'POST' })}
                  className="py-4 bg-slate-950 hover:bg-slate-900 text-slate-400 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all border border-slate-800"
                >
                  Stop
                </button>
                <button
                  onClick={() => fetch('http://localhost:3001/api/system/start-whatsapp', { method: 'POST' })}
                  className="py-4 bg-slate-950 hover:bg-slate-900 text-slate-400 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all border border-slate-800"
                >
                  Start
                </button>
              </div>

              <button
                onClick={() => fetch('http://localhost:3001/api/system/clear-sessions', { method: 'POST' })}
                className="w-full py-4 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all border border-blue-500/30"
              >
                Limpar Sessões (Opção A)
              </button>
            </div>
          ) : (
            <div className="bg-slate-900 border border-slate-800 rounded-[3rem] p-12 text-center flex flex-col items-center justify-center shadow-2xl h-full">
              {qrCode ? (
                <div className="bg-white p-6 rounded-[3rem] shadow-2xl animate-fadeIn">
                  <img src={qrCode} alt="WhatsApp QR" className="w-64 h-64" />
                </div>
              ) : (
                <div className="flex flex-col items-center gap-6 opacity-30">
                  <span className="text-8xl">🛰️</span>
                  <p className="text-[10px] font-black uppercase tracking-[0.5em]">Nexus Sync Offline</p>
                </div>
              )}
              <p className="text-slate-500 text-[11px] font-bold uppercase mt-10 tracking-widest leading-relaxed">
                Autorize o Klaus OS no <br/>seu dispositivo móvel.
              </p>

              <div className="w-full mt-8 grid grid-cols-2 gap-3">
                <button
                  onClick={() => fetch('http://localhost:3001/api/system/start-whatsapp', { method: 'POST' })}
                  className="py-3 bg-slate-950 hover:bg-slate-900 text-slate-400 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all border border-slate-800"
                >
                  Start
                </button>
                <button
                  onClick={() => fetch('http://localhost:3001/api/system/stop-whatsapp', { method: 'POST' })}
                  className="py-3 bg-slate-950 hover:bg-slate-900 text-slate-400 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all border border-slate-800"
                >
                  Stop
                </button>
              </div>

              <button
                onClick={() => fetch('http://localhost:3001/api/system/clear-sessions', { method: 'POST' })}
                className="w-full mt-3 py-3 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all border border-blue-500/30"
              >
                Limpar Sessões (Opção A)
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default WhatsAppModule;
