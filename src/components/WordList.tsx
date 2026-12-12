
import React, { useState, useEffect, useRef } from 'react';
import { Word } from '../types';
import { Search, Volume2, Trash2, Plus, Sparkles, Image, Calendar, AlertCircle, RefreshCw, X, Layers, MessageSquareQuote, Wand2, Eraser, Archive, Info, ArrowUp } from 'lucide-react';
import { analyzeText } from '../services/analyzeImage';
import { supabase } from '../services/supabaseClient';
import { getLocalDateString } from '../utils/stringUtils';
import ArchiveModal from './ArchiveModal';

interface WordListProps {
  words: Word[];
  onDelete: (id: string) => void;
  onDeleteByDate: (date: string) => void;
  onAdd: (english: string, turkish: string, example: string, turkish_sentence: string) => Promise<boolean>;
  onOpenUpload: () => void;
  onArchive: (id: string) => void;
  showToast?: (message: string, type?: 'success' | 'error' | 'warning') => void;
}

const REQUIRED_FIELD_AI_HINT =
  'Lütfen bu alanı doldurun yada AI ile Tamamla ile bilgileri doldurtarak kaydedebilirsiniz.';

const WordList: React.FC<WordListProps> = ({ words, onDelete, onDeleteByDate, onAdd, onOpenUpload, onArchive, showToast }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [visibleCount, setVisibleCount] = useState(21);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const [newEng, setNewEng] = useState('');
  const [newTr, setNewTr] = useState('');
  const [newEx, setNewEx] = useState('');
  const [newTrEx, setNewTrEx] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAiFilling, setIsAiFilling] = useState(false);
  const [archiveId, setArchiveId] = useState<string | null>(null);
  const aiAbortControllerRef = useRef<AbortController | null>(null);
  const flipTimerRef = useRef<NodeJS.Timeout | number | null>(null);
  const trInputRef = useRef<HTMLInputElement | null>(null);
  const engInputRef = useRef<HTMLInputElement | null>(null);

  // Çevirisi açık olan cümlenin ID'si
  const [flippedSentenceId, setFlippedSentenceId] = useState<string | null>(null);

  const filteredWords = words.filter(w =>
    w.english.toLowerCase().includes(searchTerm.toLowerCase()) ||
    w.turkish.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const displayedWords = searchTerm ? filteredWords : filteredWords.slice(0, visibleCount);

  const speak = (text: string) => {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    window.speechSynthesis.speak(u);
  };

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 400);
    };
    window.addEventListener('scroll', handleScroll);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.speechSynthesis.cancel();
      aiAbortControllerRef.current?.abort();
      if (flipTimerRef.current) {
        clearTimeout(flipTimerRef.current);
      }
    };
  }, []);

  const handleSentenceClick = (id: string) => {
    if (flipTimerRef.current) {
      clearTimeout(flipTimerRef.current);
      flipTimerRef.current = null;
    }

    if (flippedSentenceId === id) {
      setFlippedSentenceId(null);
    } else {
      setFlippedSentenceId(id);
      // 3.5 saniye sonra otomatik kapat
      flipTimerRef.current = setTimeout(() => {
        setFlippedSentenceId(prev => prev === id ? null : prev);
        flipTimerRef.current = null;
      }, 3500);
    }
  };

  useEffect(() => {
    trInputRef.current?.setCustomValidity('');
  }, [newTr]);

  useEffect(() => {
    engInputRef.current?.setCustomValidity('');
  }, [newEng]);

  const handleRequiredFieldInvalid = (e: React.FormEvent<HTMLInputElement>) => {
    if (e.currentTarget.validity.valueMissing) {
      e.currentTarget.setCustomValidity(REQUIRED_FIELD_AI_HINT);
    }
  };

  const handleForceOpen = () => {
    setIsAdding(true);
    setFormError(null);
    setTimeout(() => {
      const formElement = document.getElementById('add-word-form-container');
      if (formElement) formElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!newTr.trim()) {
      trInputRef.current?.setCustomValidity(REQUIRED_FIELD_AI_HINT);
      trInputRef.current?.reportValidity();
      return;
    }
    if (!newEng.trim()) {
      engInputRef.current?.setCustomValidity(REQUIRED_FIELD_AI_HINT);
      engInputRef.current?.reportValidity();
      return;
    }

    // Mükerrer Kontrolü (Case-Insensitive)
    const exists = words.some(w => w.english.trim().toLowerCase() === newEng.trim().toLowerCase());
    if (exists) {
      setFormError('Bu kelime zaten listenizde mevcut!');
      showToast?.(`"${newEng.trim()}" kelimesi zaten listenizde mevcut!`, 'warning');
      return;
    }

    setIsSubmitting(true);
    const success = await onAdd(newEng, newTr, newEx, newTrEx);
    setIsSubmitting(false);
    if (success) {
      setNewEng(''); setNewTr(''); setNewEx(''); setNewTrEx('');
      trInputRef.current?.setCustomValidity('');
      engInputRef.current?.setCustomValidity('');
      setIsAdding(false);
    } else {
      setFormError('Bir hata oluştu, tekrar deneyin.');
    }
  };

  const handleAiFill = async () => {
    const input = (newEng.trim() && newTr.trim()) 
      ? `${newEng.trim()} : ${newTr.trim()}` 
      : (newEng.trim() || newTr.trim());

    if (!input || input.length < 2) {
      setFormError('Lütfen en az bir kelime girin.');
      return;
    }

    setIsAiFilling(true);
    setFormError(null);

    // Abort previous in-flight AI request if any
    aiAbortControllerRef.current?.abort();
    const abortController = new AbortController();
    aiAbortControllerRef.current = abortController;

    const safetyTimeout = setTimeout(() => {
      abortController.abort();
    }, 12000);

    try {
      const result = await analyzeText(input, null, abortController.signal);
      const item = Array.isArray(result) ? result[0] : result;

      if (item) {
        setNewEng(item.english || newEng);
        setNewTr(item.turkish || newTr);
        setNewEx(item.example_sentence || '');
        setNewTrEx(item.turkish_sentence || '');
        trInputRef.current?.setCustomValidity('');
        engInputRef.current?.setCustomValidity('');
      } else {
        setFormError('Kelime analiz edilemedi, lütfen tekrar deneyin.');
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        setFormError('İşlem zaman aşımına uğradı, lütfen tekrar deneyin.');
      } else {
        setFormError(err.message || 'AI ile doldurma başarısız.');
      }
    } finally {
      clearTimeout(safetyTimeout);
      setIsAiFilling(false);
    }
  };

  const formatDate = (dateStr?: string) => {
    return getLocalDateString(dateStr);
  };

  return (
    <div className="w-full" id="word-list-section">
      <button id="force-open-add-word" className="hidden" onClick={handleForceOpen}></button>

      <div className="flex flex-col md:flex-row gap-3 mb-5">
        <div className="relative flex-1 group">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-blue-500 transition-colors pointer-events-none" size={16} />
          <input
            type="text"
            placeholder="Listende hızlıca ara..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-11 pr-10 py-2.5 bg-zinc-900 border border-white/10 rounded-xl focus:outline-none focus:border-blue-500/50 focus:bg-zinc-800 transition-all text-sm font-bold text-white placeholder:text-slate-600 h-full shadow-md shadow-black/20"
          />
          {searchTerm && (
            <button onClick={() => setSearchTerm('')} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white transition-colors">
              <X size={15} />
            </button>
          )}
        </div>
        <button
          onClick={() => {
            if (isAdding) {
              setNewEng('');
              setNewTr('');
              setNewEx('');
              setNewTrEx('');
            }
            setIsAdding(!isAdding);
            setFormError(null);
          }}
          className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all active:scale-95 whitespace-nowrap ${isAdding ? 'bg-red-500/10 text-red-500 border border-red-500/20' : 'bg-blue-600 text-white hover:bg-blue-500 shadow-lg shadow-blue-900/20'}`}
        >
          <Plus size={16} className={isAdding ? "rotate-45 transition-transform" : "transition-transform"} />
          {isAdding ? 'İptal' : 'Hızlı Ekle'}
        </button>
      </div>

      {isAdding && (
        <div id="add-word-form-container">
          <form onSubmit={handleSubmit} className="mb-6 bg-zinc-900 p-5 md:p-6 rounded-2xl border border-blue-500/20 animate-fadeIn shadow-xl relative overflow-hidden">
            <div className="mb-4">
              <div className="flex justify-between items-center mb-1">
                <h4 className="text-lg font-black text-white">Yeni Kelime</h4>
                <p className="text-[10px] font-bold text-blue-400 uppercase tracking-widest">Manuel Giriş</p>
              </div>
              <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
                <Info size={14} className="flex-shrink-0" />
                <p>Türkçe yada İngilizce kelimeni gir, diğer alanları AI tamamlasın.</p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
              <div className="relative">
                <label htmlFor="quick-add-tr" className="sr-only">Türkçe Kelime</label>
                <input
                  id="quick-add-tr"
                  name="turkish"
                  ref={trInputRef}
                  required
                  value={newTr}
                  onInvalid={handleRequiredFieldInvalid}
                  onChange={e => {
                    e.currentTarget.setCustomValidity('');
                    setNewTr(e.target.value);
                  }}
                  placeholder="Türkçe Kelime"
                  className="w-full p-3 rounded-xl bg-black border border-white/5 focus:border-blue-500 [&:user-invalid]:border-red-500/70 transition-all outline-none text-white font-bold text-xs disabled:opacity-50 placeholder:text-slate-600 placeholder:font-medium"
                  disabled={isAiFilling}
                />
              </div>
              <div className="relative">
                <label htmlFor="quick-add-eng" className="sr-only">İngilizce Kelime</label>
                <input
                  id="quick-add-eng"
                  name="english"
                  ref={engInputRef}
                  required
                  value={newEng}
                  onInvalid={handleRequiredFieldInvalid}
                  onChange={e => {
                    e.currentTarget.setCustomValidity('');
                    setNewEng(e.target.value);
                  }}
                  placeholder="İngilizce Kelime"
                  className="w-full p-3 rounded-xl bg-black border border-white/5 focus:border-blue-500 [&:user-invalid]:border-red-500/70 transition-all outline-none text-white font-bold text-xs disabled:opacity-50 placeholder:text-slate-600 placeholder:font-medium"
                  disabled={isAiFilling}
                />
              </div>
            </div>

            {/* AI Action Button */}
            <div className="flex justify-start items-center mb-4">
              <button
                type="button"
                onClick={handleAiFill}
                disabled={isAiFilling || (!newEng && !newTr)}
                className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-white hover:text-white transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed bg-purple-600 px-4 py-2 rounded-xl hover:bg-purple-500 shadow-md shadow-purple-600/20 active:scale-95 border-none"
              >
                <Wand2 size={13} className={isAiFilling ? "animate-spin" : ""} />
                {isAiFilling ? 'AI Analiz Ediyor...' : 'AI ile Tamamla'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
              <input value={newTrEx} onChange={e => setNewTrEx(e.target.value)} placeholder="Türkçe Cümle" className="w-full p-3 rounded-xl bg-black border border-white/5 focus:border-blue-500 transition-all outline-none text-white font-bold text-xs disabled:opacity-50 placeholder:text-slate-600 placeholder:font-medium" disabled={isAiFilling} />
              <input value={newEx} onChange={e => setNewEx(e.target.value)} placeholder="İngilizce Cümle" className="w-full p-3 rounded-xl bg-black border border-white/5 focus:border-blue-500 transition-all outline-none text-white font-bold text-xs disabled:opacity-50 placeholder:text-slate-600 placeholder:font-medium" disabled={isAiFilling} />
            </div>
            {formError && <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 rounded-xl flex items-center gap-2 text-red-400 animate-shake"><AlertCircle size={16} /> <span className="font-bold text-xs">{formError}</span></div>}

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-fit bg-blue-600 hover:bg-blue-500 text-white px-5 py-2.5 rounded-xl font-black text-xs shadow-md shadow-blue-900/20 transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center text-center"
              >
                {isSubmitting ? 'Kontrol Ediliyor...' : 'Listeye Kaydet'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setNewEng(''); setNewTr(''); setNewEx(''); setNewTrEx('');
                  trInputRef.current?.setCustomValidity('');
                  engInputRef.current?.setCustomValidity('');
                  setFormError(null);
                }}
                className="p-2.5 bg-zinc-800 hover:bg-zinc-700 text-slate-400 hover:text-white rounded-xl transition-all border border-white/5 disabled:opacity-50"
                title="Temizle"
              >
                <Eraser size={16} />
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {displayedWords.map((word) => {
          const dateStr = formatDate(word.created_at);
          const isFlipped = flippedSentenceId === word.id;

          const displayTurkish = word.turkish?.trim() || word.english.trim();
          const displaySentence = (word.example_sentence && word.example_sentence.trim().length > 2)
            ? word.example_sentence.trim()
            : `I am practicing '${word.english}'.`;
          const displayTrSentence = (word.turkish_sentence && word.turkish_sentence.trim().length > 2)
            ? word.turkish_sentence.trim()
            : `'${word.english}' kalıbını çalışıyorum.`;

          return (
            <div key={word.id} className="bg-zinc-800/90 p-4 rounded-2xl border-b-4 border-slate-700 hover:border-slate-500 transition-all group relative flex flex-col h-full items-start text-left shadow-md">
              {word.set_name && (
                <div className="absolute top-0 right-0 bg-blue-500/20 text-blue-400 text-[8px] font-black uppercase px-2.5 py-1 rounded-bl-lg border-l border-b border-blue-500/20 flex items-center gap-1 backdrop-blur-sm z-10">
                  <Layers size={10} /> {word.set_name}
                </div>
              )}

              <div className="flex justify-between items-start w-full mb-1 mt-0.5">
                <h3 className="text-base font-black text-white group-hover:text-blue-400 transition-colors leading-tight">{word.english}</h3>
                <button onClick={() => speak(word.english)} className="text-slate-600 hover:text-blue-400 p-1.5 rounded-lg bg-white/5 transition-all flex-shrink-0 ml-2">
                  <Volume2 size={15} />
                </button>
              </div>
              <p className="text-slate-400 font-semibold text-xs mb-3">{displayTurkish}</p>

              <div
                className="perspective-1000 w-full mb-3 cursor-pointer group/sentence select-none"
                onClick={() => handleSentenceClick(word.id)}
                title="Çeviriyi görmek için tıkla"
              >
                <div className={`relative w-full transition-transform duration-700 transform-style-3d min-h-[72px] ${isFlipped ? 'rotate-y-180' : ''}`}>

                  {/* ÖN YÜZ (EN Cümle) */}
                  <div className="absolute inset-0 backface-hidden bg-black/40 border border-white/5 p-3 rounded-xl group-hover/sentence:bg-black/60 group-hover/sentence:border-blue-500/30 transition-all flex items-center">
                    <p className="text-[11px] font-medium leading-relaxed text-blue-100 italic relative z-10 pr-6">
                      "{displaySentence}"
                    </p>
                    <div 
                      className="absolute bottom-2 right-2 p-1 rounded-md bg-white/5 border border-white/10 text-slate-400 group-hover/sentence:text-blue-400 group-hover/sentence:border-blue-500/40 group-hover/sentence:bg-blue-500/10 transition-all duration-300 flex items-center justify-center shadow-sm"
                      title="Kartı çevir"
                    >
                      <RefreshCw size={11} className="transition-transform duration-500 group-hover/sentence:rotate-180" />
                    </div>
                  </div>

                  {/* ARKA YÜZ (TR Çeviri) */}
                  <div className="absolute inset-0 backface-hidden rotate-y-180 bg-blue-600 border border-blue-500 p-3 rounded-xl flex items-center shadow-md shadow-blue-900/20 group-hover/sentence:bg-blue-500 transition-colors">
                    <p className="text-[10px] font-bold leading-relaxed text-white uppercase tracking-wider relative z-10 pr-6">
                      {displayTrSentence}
                    </p>
                    <div 
                      className="absolute bottom-2 right-2 p-1 rounded-md bg-black/20 border border-white/20 text-white/80 group-hover/sentence:text-white group-hover/sentence:bg-black/30 transition-all duration-300 flex items-center justify-center shadow-sm"
                      title="İngilizceye dön"
                    >
                      <RefreshCw size={11} className="transition-transform duration-500 group-hover/sentence:-rotate-180" />
                    </div>
                  </div>

                </div>
              </div>

              <div className="w-full flex justify-between items-center mt-auto pt-1">
                <button 
                  onClick={() => onDeleteByDate(dateStr)} 
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-orange-500/10 text-orange-500 border border-orange-500/20 hover:bg-orange-500 hover:text-white transition-all group/date"
                  title="bu tarihte yüklenenleri sil."
                >
                  <Calendar size={12} /> <span className="text-[9px] font-black tracking-widest">{dateStr}</span>
                </button>
                <div className="flex items-center gap-1.5">
                  {/* Archive Button with Tooltip */}
                  <div className="relative group/btn">
                    <button
                      onClick={() => setArchiveId(word.id)}
                      className="p-2 bg-blue-500/10 text-blue-400 rounded-lg hover:bg-blue-500 hover:text-white transition-all active:scale-90"
                    >
                      <Archive size={14} />
                    </button>
                    <div className="absolute bottom-full mb-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-zinc-800 text-white text-[8px] font-black uppercase tracking-widest rounded opacity-0 group-hover/btn:opacity-100 transition-all duration-200 pointer-events-none whitespace-nowrap border border-white/10 shadow-xl z-50">
                      Arşivle
                      <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-zinc-800 border-b border-r border-white/10 rotate-45"></div>
                    </div>
                  </div>

                  {/* Delete Button with Tooltip */}
                  <div className="relative group/btn">
                    <button
                      onClick={() => onDelete(word.id)}
                      className="p-2 bg-red-500/10 text-red-500 rounded-lg hover:bg-red-500 hover:text-white transition-all active:scale-90"
                    >
                      <Trash2 size={14} />
                    </button>
                    <div className="absolute bottom-full mb-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-zinc-800 text-white text-[8px] font-black uppercase tracking-widest rounded opacity-0 group-hover/btn:opacity-100 transition-all duration-200 pointer-events-none whitespace-nowrap border border-white/10 shadow-xl z-50">
                      Sil
                      <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-zinc-800 border-b border-r border-white/10 rotate-45"></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {!searchTerm && visibleCount < filteredWords.length && (
        <div className="w-full flex justify-center mt-6">
          <button
            onClick={() => setVisibleCount(prev => prev + 21)}
            className="px-6 py-2.5 bg-zinc-900 border border-white/10 rounded-full text-slate-400 font-bold text-xs hover:bg-white/10 hover:text-white transition-all active:scale-95 shadow-md"
          >
            Daha Fazla Göster ({filteredWords.length - visibleCount} kaldı)
          </button>
        </div>
      )}

      {archiveId && (
        <ArchiveModal
          onConfirm={() => {
            if (archiveId) {
              onArchive(archiveId);
              setArchiveId(null);
            }
          }}
          onCancel={() => setArchiveId(null)}
        />
      )}

      {/* Scroll to Top Button */}
      {showScrollTop && (
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-10 left-6 md:left-[calc(50%-660px)] z-50 group flex flex-col items-center gap-2 p-3 bg-zinc-900/80 backdrop-blur-xl hover:bg-blue-600/10 border border-white/10 hover:border-blue-500/30 rounded-3xl transition-all duration-500 hover:scale-110 active:scale-95 shadow-2xl shadow-black/40"
          title="yukarıya dön"
        >
          <div className="w-10 h-10 bg-blue-500/10 text-blue-400 rounded-2xl flex items-center justify-center animate-bounce group-hover:bg-blue-500 group-hover:text-white transition-all duration-500">
            <ArrowUp size={20} />
          </div>
          <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest group-hover:text-blue-400 transition-colors opacity-0 group-hover:opacity-100 transition-opacity duration-300">yukarıya dön</span>
        </button>
      )}
    </div>
  );
};

export default WordList;
