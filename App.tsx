import React, { useState, useEffect, useRef } from 'react';
import { 
  Wifi, User, Zap, FileText, AlertCircle, 
  Smartphone, Trash2, CheckCircle2, XCircle, 
  ClipboardCheck, Sparkles, Grid, Plus, Battery
} from 'lucide-react';
import { ShiftType, SiteFault, PlannedWork, GeneralNote } from './types';
import { getCurrentShift } from './constants';
import { generateAISummary } from './geminiService';
import { 
  getShiftId, syncFaults, syncPlanned, syncNotes, syncShiftDetails, 
  dbAddFault, dbUpdateFault, dbDeleteFault, dbAddPlanned, 
  dbDeletePlanned, dbAddNote, dbDeleteNote, dbUpdateShiftDetails, db
} from './firebaseService';

const App: React.FC = () => {
  const [today] = useState(new Date().toLocaleDateString('he-IL'));
  const currentShiftType = getCurrentShift() as ShiftType;
  const shiftDocId = getShiftId(today, currentShiftType);

  const [faults, setFaults] = useState<SiteFault[]>([]);
  const [plannedWorks, setPlannedWorks] = useState<PlannedWork[]>([]);
  const [notes, setNotes] = useState<GeneralNote[]>([]);
  const [controllers, setControllers] = useState<[string, string]>(['', '']);
  
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [copyStatus, setCopyStatus] = useState(false);
  const [aiResult, setAiResult] = useState<string | null>(null);

  const [faultForm, setFaultForm] = useState({
    siteNumber: '', siteName: '', reason: '', isPower: false, batteryBackupTime: ''
  });
  const [newPlanned, setNewPlanned] = useState('');
  const [newNote, setNewNote] = useState('');

  const typingTimeoutRef = useRef<any>(null);

  useEffect(() => {
    if (!db) return;
    const unsubFaults = syncFaults(shiftDocId, (data) => setFaults(data as SiteFault[]), () => {});
    const unsubPlanned = syncPlanned(shiftDocId, (data) => setPlannedWorks(data as PlannedWork[]));
    const unsubNotes = syncNotes(shiftDocId, (data) => setNotes(data as GeneralNote[]));
    const unsubShift = syncShiftDetails(shiftDocId, (data) => {
      if (data.controllers) setControllers(data.controllers);
    });
    return () => { unsubFaults(); unsubPlanned(); unsubNotes(); unsubShift(); };
  }, [shiftDocId]);

  const updateControllersCloud = (newControllers: [string, string]) => {
    setControllers(newControllers);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      dbUpdateShiftDetails(shiftDocId, { controllers: newControllers });
    }, 1000);
  };

  const addFault = async () => {
    if (!faultForm.siteNumber || !faultForm.siteName) return;
    await dbAddFault(shiftDocId, {
      siteNumber: faultForm.siteNumber,
      siteName: faultForm.siteName,
      reason: faultForm.reason,
      downtime: '',
      isPowerIssue: faultForm.isPower,
      batteryBackupTime: faultForm.isPower ? faultForm.batteryBackupTime : '',
      status: 'open',
      treatment: ''
    });
    setFaultForm({ siteNumber: '', siteName: '', reason: '', isPower: false, batteryBackupTime: '' });
  };

  const addPlanned = async () => {
    if (!newPlanned.trim()) return;
    await dbAddPlanned(shiftDocId, newPlanned);
    setNewPlanned('');
  };

  const addNote = async () => {
    if (!newNote.trim()) return;
    await dbAddNote(shiftDocId, newNote.trim());
    setNewNote('');
  };

  const buildSummaryText = () => {
    let text = `📋 סיכום משמרת NOC - ${currentShiftType}\n📅 תאריך: ${today}\n👤 בקרים: ${controllers.filter(Boolean).join(' ו- ')}\n\n`;
    
    text += `⚠️ תקלות אתרים:\n\n`;
    
    const openFaults = faults.filter(f => f.status === 'open');
    const closedFaults = faults.filter(f => f.status === 'closed');

    text += `תקלות פתוחות:\n`;
    if (openFaults.length === 0) {
      text += `אין תקלות פתוחות.\n`;
    } else {
      openFaults.forEach((f, i) => {
        text += `${i+1}. אתר ${f.siteNumber} (${f.siteName})\n`;
        text += `   - סיבה: ${f.reason}${f.isPowerIssue ? ` (חשמל${f.batteryBackupTime ? `, גיבוי: ${f.batteryBackupTime}` : ''})` : ''}\n`;
        text += `   - זמן השבתה: ${f.downtime || 'טרם עודכן'}\n`;
        text += `   - טיפול: ${f.treatment || 'במעקב'}\n\n`;
      });
    }

    text += `תקלות שנסגרו :\n`;
    if (closedFaults.length === 0) {
      text += `אין תקלות שנסגרו.\n`;
    } else {
      closedFaults.forEach((f, i) => {
        text += `${i+1}. אתר ${f.siteNumber} (${f.siteName})\n`;
        text += `   - סיבה: ${f.reason}${f.isPowerIssue ? ` (חשמל${f.batteryBackupTime ? `, גיבוי: ${f.batteryBackupTime}` : ''})` : ''}\n`;
        text += `   - זמן השבתה: ${f.downtime || 'טרם עודכן'}\n`;
        text += `   - טיפול: ${f.treatment || 'בוצע'}\n\n`;
      });
    }

    text += `🛠️ עבודות יזומות:\n`;
    text += plannedWorks.length ? plannedWorks.map(p => `- ${p.description}`).join('\n') : 'אין עבודות יזומות';
    
    text += `\n\n📢 אירועים חריגים:\n`;
    if (notes.length === 0) {
      text += `אין אירועים חריגים.`;
    } else {
      const numbers = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שביעי", "שמיני", "תשיעי", "עשירי"];
      notes.forEach((n, i) => {
        const indexStr = numbers[i] || `${i + 1}`;
        text += `אירוע ${indexStr} : ${n.content}\n`;
      });
    }
    
    return text;
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col font-sans" dir="rtl">
      {/* Header NOC1 */}
      <header className="bg-white border-b border-gray-200 px-10 py-5 flex items-center justify-between shadow-sm sticky top-0 z-50">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(buildSummaryText())}`, '_blank')}
            className="bg-[#3eb35f] text-white px-7 py-2.5 rounded-xl font-black text-sm hover:bg-[#34a053] transition shadow-md"
          >
            וואטסאפ
          </button>
          <button 
            disabled={isAiLoading}
            onClick={async () => {
              setIsAiLoading(true);
              const res = await generateAISummary(faults, plannedWorks, { controllers, shiftType: currentShiftType, date: today, generalNotes: notes.map(n => n.content).join(', ') });
              if (res) setAiResult(res);
              setIsAiLoading(false);
            }}
            className="bg-[#eef2ff] text-[#4f46e5] px-7 py-2.5 rounded-xl font-black text-sm flex items-center gap-2 hover:bg-[#e0e7ff] transition border border-[#c7d2fe] disabled:opacity-50"
          >
            <Sparkles size={16} /> {isAiLoading ? 'מנתח...' : 'סיכום AI'}
          </button>
        </div>

        <div className="flex items-center gap-5">
          <div className="flex flex-col items-end">
            <div className="flex items-center gap-2 font-[900] text-[#1e293b] text-xl tracking-tighter">
              <Wifi size={20} className="text-emerald-500" />
              ControlShift Sync
            </div>
            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">בסיס נתונים משותף בזמן אמת</span>
          </div>
          <div className="bg-[#4f46e5] p-3 rounded-xl text-white shadow-lg shadow-indigo-100">
            <Grid size={24} />
          </div>
        </div>
      </header>

      <main className="max-w-[1600px] mx-auto w-full p-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-8 space-y-10">
          {/* Report Form */}
          <div className="bg-white rounded-[24px] shadow-sm border border-gray-100 overflow-hidden">
            <div className="h-1.5 bg-[#4f46e5]"></div>
            <div className="p-10">
              <div className="flex justify-end items-center mb-8">
                <div className="flex items-center gap-3 text-gray-500">
                  <span className="font-black text-sm">דיווח תקלה חדשה</span>
                  <AlertCircle size={20} className="text-[#4f46e5]" />
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-8 mb-6">
                <input type="text" placeholder="מספר אתר" className="w-full p-4 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:border-indigo-500 focus:bg-white transition text-right font-bold" value={faultForm.siteNumber} onChange={e => setFaultForm({...faultForm, siteNumber: e.target.value})} />
                <input type="text" placeholder="שם אתר" className="w-full p-4 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:border-indigo-500 focus:bg-white transition text-right font-bold" value={faultForm.siteName} onChange={e => setFaultForm({...faultForm, siteName: e.target.value})} />
                <div className="col-span-2">
                  <input type="text" placeholder="סיבת ירידה" className="w-full p-4 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:border-indigo-500 focus:bg-white transition text-right font-bold" value={faultForm.reason} onChange={e => setFaultForm({...faultForm, reason: e.target.value})} />
                </div>
              </div>

              <div className="flex flex-col gap-4 mb-10">
                <div className="flex items-center justify-end gap-3">
                  <label className="text-sm font-black text-gray-700">תקלת חשמל / חב"ח</label>
                  <input type="checkbox" className="w-6 h-6 rounded-md border-gray-200 text-indigo-600 focus:ring-indigo-500 cursor-pointer" checked={faultForm.isPower} onChange={e => setFaultForm({...faultForm, isPower: e.target.checked})} />
                </div>
                
                {faultForm.isPower && (
                  <div className="flex items-center justify-end gap-3 animate-in slide-in-from-top-2 duration-200">
                    <div className="relative w-full max-w-xs">
                      <input 
                        type="text" 
                        placeholder="זמן גיבוי מצברים (לדוגמה: 4 שעות)" 
                        className="w-full p-4 bg-indigo-50 border border-indigo-200 rounded-xl text-sm outline-none focus:border-indigo-500 focus:bg-white transition text-right font-bold pr-12" 
                        value={faultForm.batteryBackupTime} 
                        onChange={e => setFaultForm({...faultForm, batteryBackupTime: e.target.value})} 
                      />
                      <Battery className="absolute right-4 top-1/2 -translate-y-1/2 text-indigo-400" size={20} />
                    </div>
                  </div>
                )}
              </div>

              <button onClick={addFault} className="w-full bg-[#4661eb] text-white py-5 rounded-2xl font-black text-xl hover:bg-[#3a52d4] transition shadow-xl shadow-indigo-100 active:scale-[0.99]">
                שלח למסד הנתונים המשותף
              </button>
            </div>
          </div>

          {/* Faults Table */}
          <div className="space-y-6">
            <div className="flex justify-between items-center px-4">
              <button 
                onClick={() => { navigator.clipboard.writeText(buildSummaryText()); setCopyStatus(true); setTimeout(()=>setCopyStatus(false),2000); }} 
                className="bg-white border border-gray-200 px-5 py-2.5 rounded-xl text-xs font-black flex items-center gap-3 hover:bg-gray-50 transition text-gray-600 shadow-sm"
              >
                <ClipboardCheck size={16} className={copyStatus ? "text-emerald-500" : "text-gray-400"} />
                {copyStatus ? "הועתק ללוח!" : "העתק סיכום נקי"}
              </button>
              <div className="flex items-center gap-3 text-[#1e293b]">
                <h3 className="font-black text-xl tracking-tight">אתרים בטיפול ({faults.length})</h3>
                <Smartphone size={22} className="text-[#4f46e5]" />
              </div>
            </div>

            <div className="bg-white rounded-[24px] shadow-sm border border-gray-100 overflow-hidden">
              <table className="w-full text-right">
                <thead className="bg-[#fcfdfe] text-gray-400 text-[10px] font-black uppercase tracking-widest border-b border-gray-100">
                  <tr>
                    <th className="px-8 py-5">אתר</th>
                    <th className="px-8 py-5">סיבה וגיבוי</th>
                    <th className="px-8 py-5">טיפול</th>
                    <th className="px-8 py-5">השבתה</th>
                    <th className="px-8 py-5 text-center">סטטוס</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {faults.map(f => (
                    <tr key={f.id} className={`${f.status === 'closed' ? 'opacity-60 grayscale' : ''} hover:bg-gray-50 transition-colors`}>
                      <td className="px-8 py-6">
                        <div className="font-black text-[#1e293b] text-lg leading-none mb-1">{f.siteNumber}</div>
                        <div className="text-[10px] text-gray-400 font-bold">{f.siteName}</div>
                      </td>
                      <td className="px-8 py-6">
                        <div className="text-sm font-bold text-gray-600">{f.reason}</div>
                        {f.isPowerIssue && (
                          <div className="flex items-center gap-1 mt-1">
                            <Battery size={12} className="text-amber-500" />
                            <span className="text-[10px] font-black text-amber-600 uppercase">גיבוי: {f.batteryBackupTime || 'לא צוין'}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-8 py-6">
                        <input type="text" className="w-full bg-transparent text-sm font-bold text-indigo-700 outline-none border-b border-dashed border-gray-100 focus:border-indigo-400" value={f.treatment} onChange={e => dbUpdateFault(f.id, { treatment: e.target.value })} placeholder="עדכן טיפול..." />
                      </td>
                      <td className="px-8 py-6">
                        <input 
                          type="text" 
                          className="w-full bg-transparent text-sm font-black text-gray-500 outline-none border-b border-dashed border-gray-100 focus:border-indigo-400" 
                          value={f.downtime} 
                          onChange={e => dbUpdateFault(f.id, { downtime: e.target.value })} 
                          placeholder="הזן השבתה..." 
                        />
                      </td>
                      <td className="px-8 py-6">
                        <div className="flex justify-center gap-3">
                          <button onClick={() => dbUpdateFault(f.id, { status: f.status === 'open' ? 'closed' : 'open' })} className={`p-2.5 rounded-xl transition ${f.status === 'closed' ? 'bg-emerald-500 text-white shadow-lg' : 'text-gray-300 hover:text-emerald-500'}`}>
                            <CheckCircle2 size={24} />
                          </button>
                          <button onClick={() => confirm('למחוק?') && dbDeleteFault(f.id)} className="p-2.5 text-gray-200 hover:text-rose-500 transition">
                            <Trash2 size={24} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="lg:col-span-4 space-y-8">
          <div className="bg-white rounded-[24px] p-8 shadow-sm border border-gray-100">
            <h2 className="font-black text-gray-700 mb-6 flex items-center justify-end gap-3 text-sm">
              צוות בקרים <User size={18} className="text-[#4f46e5]" />
            </h2>
            <div className="space-y-4">
              <input type="text" placeholder="בקר א'" className="w-full p-4 bg-gray-50 border border-gray-100 rounded-xl text-sm outline-none focus:border-indigo-400 transition font-bold text-right" value={controllers[0]} onChange={e => updateControllersCloud([e.target.value, controllers[1]])} />
              <input type="text" placeholder="בקר ב'" className="w-full p-4 bg-gray-50 border border-gray-100 rounded-xl text-sm outline-none focus:border-indigo-400 transition font-bold text-right" value={controllers[1]} onChange={e => updateControllersCloud([controllers[0], e.target.value])} />
            </div>
          </div>

          <div className="bg-white rounded-[24px] p-8 shadow-sm border border-gray-100">
            <h2 className="font-black text-gray-700 mb-6 flex items-center justify-end gap-3 text-sm">
              עבודות יזומות <Zap size={18} className="text-amber-500" />
            </h2>
            <div className="flex gap-3 mb-6">
              <input type="text" placeholder="תיאור העבודה..." className="flex-1 p-4 bg-gray-50 border border-gray-100 rounded-xl text-sm outline-none focus:border-indigo-400 transition font-bold text-right" value={newPlanned} onChange={e => setNewPlanned(e.target.value)} onKeyDown={e => e.key === 'Enter' && addPlanned()} />
              <button onClick={addPlanned} className="bg-[#1e293b] text-white w-12 h-12 rounded-xl flex items-center justify-center font-black text-2xl hover:bg-black transition shadow-lg">+</button>
            </div>
            <div className="space-y-3">
              {plannedWorks.map(p => (
                <div key={p.id} className="flex justify-between items-center bg-gray-50 p-4 rounded-xl text-xs group">
                  <button onClick={() => dbDeletePlanned(p.id)} className="text-gray-200 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition"><Trash2 size={16}/></button>
                  <span className="font-bold text-gray-600 text-right">{p.description}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-[24px] p-8 shadow-sm border border-gray-100">
            <h2 className="font-black text-gray-700 mb-6 flex items-center justify-end gap-3 text-sm">
              אירועים חריגים <FileText size={18} className="text-[#4f46e5]" />
            </h2>
            <div className="flex flex-col gap-3 mb-6">
              <textarea 
                placeholder="כתוב אירוע חדש..." 
                className="w-full p-4 bg-gray-50 border border-gray-100 rounded-xl text-sm outline-none focus:border-indigo-400 transition font-bold text-right leading-relaxed resize-none h-24" 
                value={newNote} 
                onChange={e => setNewNote(e.target.value)}
              />
              <button onClick={addNote} className="w-full bg-[#4f46e5] text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-indigo-700 transition shadow-md">
                <Plus size={18} /> שמור אירוע לכולם
              </button>
            </div>
            <div className="space-y-4 max-h-[400px] overflow-y-auto pr-1">
              {notes.map((n, idx) => (
                <div key={n.id} className="bg-slate-50 border border-slate-100 p-4 rounded-xl relative group shadow-sm">
                  <button onClick={() => dbDeleteNote(n.id)} className="absolute top-2 left-2 text-gray-300 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition p-1">
                    <Trash2 size={14} />
                  </button>
                  <div className="text-xs font-bold text-indigo-700 mb-1 text-right">
                    אירוע {["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שביעי", "שמיני", "תשיעי", "עשירי"][idx] || idx + 1}:
                  </div>
                  <div className="text-xs font-bold text-gray-700 text-right leading-relaxed whitespace-pre-wrap">
                    {n.content}
                  </div>
                  <div className="text-[9px] text-gray-400 mt-2 text-left font-medium">
                    {new Date(n.createdAt).toLocaleTimeString('he-IL')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>

      {/* AI Modal */}
      {aiResult && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center z-[100] p-6">
          <div className="bg-white rounded-[32px] w-full max-w-2xl shadow-2xl p-10 flex flex-col max-h-[85vh]">
            <div className="flex justify-between items-center mb-6">
              <button onClick={() => setAiResult(null)} className="p-2 hover:bg-gray-100 rounded-full transition text-gray-400"><XCircle size={28} /></button>
              <h3 className="text-2xl font-black text-indigo-900 flex items-center gap-3">
                ניתוח AI משמרת <Sparkles size={28} className="text-indigo-500" />
              </h3>
            </div>
            <div className="bg-slate-50 p-8 rounded-2xl border border-slate-100 text-slate-700 leading-loose whitespace-pre-wrap font-bold text-right overflow-y-auto flex-1 text-md">
              {aiResult}
            </div>
            <button onClick={() => { navigator.clipboard.writeText(aiResult!); setAiResult(null); }} className="mt-8 bg-indigo-600 text-white py-5 rounded-2xl font-black text-lg hover:bg-indigo-700 transition shadow-xl">העתק וסגור</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;