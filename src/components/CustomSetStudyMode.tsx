
import React, { useState, useEffect, useRef } from 'react';
import { Word, LanguageDirection, LanguageLocale } from '../types';
import { ArrowLeft, Volume2, CheckCircle2, XCircle, Eraser, Languages, Eye, Trophy, RotateCcw, Info, Plus, Home, ArrowUp, RefreshCw, BookOpen, Zap } from 'lucide-react';
import { wordService, supabase } from '../services/supabaseClient';
import { analyzeText } from '../services/analyzeImage';
import { isMatch as checkAnswerMatch, isDuplicateWord } from '../utils/stringUtils';
import confetti from 'canvas-confetti';
import { userStateService } from '../services/userStateService';

interface CustomSetStudyModeProps {
    words: Word[];
    onExit: () => void;
    onGoHome: () => void;
    showToast: (message: string, type?: "success" | "error" | "warning") => void;
    onWordAdded?: (word: Word) => void;
    existingWords?: Word[];
    onGoToFlashcards?: () => void;
    onGoToQuiz?: () => void;
    userId?: string;
}

interface ProgressState {
    input: string;
    status: 'IDLE' | 'CORRECT' | 'WRONG';
}

const REVEAL_CONFIRM_TIMEOUT_MS = 3000;

const CustomSetStudyMode: React.FC<CustomSetStudyModeProps> = ({ words, onExit, onGoHome, showToast, onWordAdded, existingWords = [], onGoToFlashcards, onGoToQuiz, userId }) => {
    const setName = words[0]?.set_name || 'default_set';
    
    // DÜZELTME: Varsayılan yön TR_EN (Türkçe -> İngilizce) yapıldı.
    const languagePrefKey = `lingua_set_pref_${setName.replace(/\s+/g, '_')}`;
    const [direction, setDirection] = useState<LanguageDirection>(() => {
        const saved = localStorage.getItem(languagePrefKey);
        return (saved as LanguageDirection) || LanguageDirection.TR_EN;
    });

    const storageKey = `lingua_set_progress_${setName.replace(/\s+/g, '_')}_${direction}`;

    const [progress, setProgress] = useState<Record<string, ProgressState>>({});

    // YARDIMCI: Dil Tespiti
    const detectLang = (text: string): 'tr' | 'en' | 'unknown' => {
        if (!text) return 'unknown';
        const trChars = /[çğıöşüÇĞİÖŞÜ]/;
        if (trChars.test(text)) return 'tr';
        const enWords = new Set(['the', 'is', 'are', 'a', 'an', 'to', 'in', 'of', 'and', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'my', 'your']);
        const trWords = new Set(['bir', 'bu', 've', 'ile', 'ne', 'mi', 'mı', 'mu', 'mü', 'o', 'şu', 'biz', 'siz', 'onlar', 'ben', 'sen']);

        const words = text.toLowerCase().replace(/[.,!?]/g, '').split(/\s+/);
        if (words.some(w => enWords.has(w))) return 'en';
        if (words.some(w => trWords.has(w))) return 'tr';
        return 'unknown';
    };

    // HEURISTIC: Set'in verisi ters mi (Swapped) kaydedilmiş?
    const isSetDataSwapped = React.useMemo(() => {
        let enCountInTrCol = 0;
        let trCountInTrCol = 0;
        let checkLimit = Math.min(words.length, 10); 

        for (let i = 0; i < checkLimit; i++) {
            const w = words[i];
            const content = w.turkish_sentence || w.turkish || "";
            const lang = detectLang(content);
            if (lang === 'en') enCountInTrCol++;
            if (lang === 'tr') trCountInTrCol++;
        }
        return enCountInTrCol > trCountInTrCol;
    }, [words]);

    useEffect(() => {
        localStorage.setItem(languagePrefKey, direction);
        userStateService.saveStateKey(userId, languagePrefKey, direction);
    }, [direction, languagePrefKey, userId]);

    const [showFinishedModal, setShowFinishedModal] = useState(false);
    const [activeInfoIndex, setActiveInfoIndex] = useState(0);

    useEffect(() => {
        const timer = setInterval(() => {
            setActiveInfoIndex(prev => (prev === 0 ? 1 : 0));
        }, 4500);
        return () => clearInterval(timer);
    }, []);
    
    // Custom Modal States
    const [selectionToAdd, setSelectionToAdd] = useState<{ text: string, word: Word } | null>(null);
    const [isAddingWord, setIsAddingWord] = useState(false);
    const [showResetConfirm, setShowResetConfirm] = useState(false);
    const [confirmRevealId, setConfirmRevealId] = useState<string | null>(null);
    const [showScrollTop, setShowScrollTop] = useState(false);
    const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const confettiRafRef = useRef<number | null>(null);

    useEffect(() => {
        const handleScroll = () => {
            setShowScrollTop(window.scrollY > 400);
        };
        window.addEventListener('scroll', handleScroll);
        return () => {
            window.removeEventListener('scroll', handleScroll);
            window.speechSynthesis.cancel();
            if (focusTimerRef.current) {
                clearTimeout(focusTimerRef.current);
            }
            if (revealTimerRef.current) {
                clearTimeout(revealTimerRef.current);
            }
            if (confettiRafRef.current !== null) {
                cancelAnimationFrame(confettiRafRef.current);
            }
        };
    }, []);

    // Yükleme
    useEffect(() => {
        const buildInitialProgress = (): Record<string, ProgressState> => {
            const initial: Record<string, ProgressState> = {};
            words.forEach(w => {
                initial[w.id] = { input: '', status: 'IDLE' };
            });
            return initial;
        };

        const saved = localStorage.getItem(storageKey);
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                setProgress(parsed);
            } catch {
                localStorage.removeItem(storageKey);
                setProgress(buildInitialProgress());
            }
        } else {
            setProgress(buildInitialProgress());
        }
    }, [words, storageKey]);

    // Kaydetme
    useEffect(() => {
        if (Object.keys(progress).length > 0) {
            localStorage.setItem(storageKey, JSON.stringify(progress));
            userStateService.saveStateKey(userId, storageKey, JSON.stringify(progress));
        }
    }, [progress, storageKey, userId]);

    // Konfeti Tetikleyici
    const triggerSuccessConfetti = () => {
        if (confettiRafRef.current !== null) {
            cancelAnimationFrame(confettiRafRef.current);
            confettiRafRef.current = null;
        }
        const duration = 3000;
        const end = Date.now() + duration;

        const frame = () => {
            confetti({
                particleCount: 2,
                angle: 60,
                spread: 55,
                origin: { x: 0 },
                colors: ['#3b82f6', '#eab308', '#ffffff']
            });
            confetti({
                particleCount: 2,
                angle: 120,
                spread: 55,
                origin: { x: 1 },
                colors: ['#3b82f6', '#eab308', '#ffffff']
            });

            if (Date.now() < end) {
                confettiRafRef.current = requestAnimationFrame(frame);
            } else {
                confettiRafRef.current = null;
            }
        };
        confettiRafRef.current = requestAnimationFrame(frame);
    };

    const completedCount = Object.values(progress).filter((p: ProgressState) => p?.status === 'CORRECT' && p?.input?.trim()).length;
    const progressPercentage = words.length > 0 ? Math.round((completedCount / words.length) * 100) : 0;

    useEffect(() => {
        if (words.length > 0 && completedCount === words.length) {
            if (!showFinishedModal) {
                setShowFinishedModal(true);
                triggerSuccessConfetti();
            }
        }
    }, [completedCount, words.length, showFinishedModal]);

    // Normalizasyon Fonksiyonu    // speak fonksiyonu
    const speak = (text: string, lang: LanguageLocale) => {
        if (!text) return;
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang;
        u.rate = 0.8;
        window.speechSynthesis.speak(u);
    };

    const handleInputChange = (id: string, value: string, targetText: string, currentIndex: number) => {
        const isMatch = checkAnswerMatch(value, targetText);

        setProgress(prev => ({
            ...prev,
            [id]: {
                ...prev[id],
                input: value,
                status: isMatch ? 'CORRECT' : 'IDLE'
            }
        }));

        if (isMatch) {
            const targetLang = direction === LanguageDirection.TR_EN ? LanguageLocale.EN : LanguageLocale.TR;
            speak(targetText, targetLang);

            if (focusTimerRef.current) {
                clearTimeout(focusTimerRef.current);
            }
            focusTimerRef.current = setTimeout(() => {
                const nextInputId = `study-input-${currentIndex + 1}`;
                const nextElement = document.getElementById(nextInputId);
                if (nextElement) {
                    nextElement.focus();
                }
                focusTimerRef.current = null;
            }, 100);
        }
    };

    const clearLine = (id: string) => {
        setProgress(prev => ({
            ...prev,
            [id]: { input: '', status: 'IDLE' }
        }));
    };

    const checkAnswer = (id: string, targetText: string) => {
        const currentInput = progress[id]?.input || '';
        if (currentInput.trim() === '') return;

        const isCorrect = checkAnswerMatch(currentInput, targetText);

        setProgress(prev => ({
            ...prev,
            [id]: {
                ...prev[id],
                status: isCorrect ? 'CORRECT' : 'WRONG'
            }
        }));

        if (isCorrect) {
            let targetLang = direction === LanguageDirection.TR_EN ? LanguageLocale.EN : LanguageLocale.TR;
            speak(targetText, targetLang);
        }
    };

    const revealAnswerInInput = (id: string, correctText: string) => {
        setProgress(prev => ({
            ...prev,
            [id]: {
                input: correctText,
                status: 'CORRECT'
            }
        }));
    };

    const handleKeyDown = (e: React.KeyboardEvent, id: string, targetText: string) => {
        if (e.key === 'Enter') {
            checkAnswer(id, targetText);
        }
    };

    const handleManualReset = () => {
        setShowResetConfirm(true);
    };

    const handleRestart = () => {
        onExit();
    };

    const performReset = () => {
        const resetState: Record<string, ProgressState> = {};
        words.forEach(w => {
            resetState[w.id] = { input: '', status: 'IDLE' };
        });
        setProgress(resetState);
        localStorage.removeItem(storageKey);
        userStateService.saveStateKey(userId, storageKey, '{}');
        setShowFinishedModal(false);
        setShowResetConfirm(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const confirmAddToLibrary = async () => {
        if (!selectionToAdd) return;
        if (isDuplicateWord(existingWords, selectionToAdd.text)) {
            showToast(`"${selectionToAdd.text}" kelimesi zaten listenizde mevcut!`, 'warning');
            setSelectionToAdd(null);
            return;
        }

        setIsAddingWord(true);

        try {
            const { data: { session } } = await supabase!.auth.getSession();
            const userId = session?.user?.id;

            const isExactMatch = selectionToAdd.text.toLowerCase() === selectionToAdd.word.english.toLowerCase();
            
            let english = selectionToAdd.text;
            let turkish = isExactMatch ? selectionToAdd.word.turkish : '';
            let example_sentence = selectionToAdd.word.example_sentence || '';
            let turkish_sentence = selectionToAdd.word.turkish_sentence || '';

            if (!isExactMatch) {
                try {
                    const rawResult = await analyzeText(selectionToAdd.text, session);
                    const aiResult = Array.isArray(rawResult) ? rawResult[0] : rawResult;
                    if (aiResult) {
                        english = aiResult.english || selectionToAdd.text;
                        turkish = aiResult.turkish || '';
                        example_sentence = aiResult.example_sentence || '';
                        turkish_sentence = aiResult.turkish_sentence || '';
                    }
                } catch {
                    turkish = '?';
                }
            }

            if (isDuplicateWord(existingWords, english)) {
                showToast(`"${english}" kelimesi zaten listenizde mevcut!`, 'warning');
                setSelectionToAdd(null);
                return;
            }

            const addedWord = await wordService.addWord({
                english,
                turkish,
                example_sentence,
                turkish_sentence
            }, userId);

            if (addedWord) {
                onWordAdded?.(addedWord);
                showToast(`"${addedWord.english}" kelimesi listenize eklendi!`, 'success');
            } else {
                showToast('Kelime eklenirken bir hata oluştu.', 'error');
            }
            setSelectionToAdd(null);
        } catch {
            showToast('Kelime eklenirken bir hata oluştu.', 'error');
        } finally {
            setIsAddingWord(false);
        }
    };

    const handlePromptDoubleClick = (word: Word) => {
        const selection = window.getSelection()?.toString().trim();
        if (!selection || selection.length < 1) return;
        setSelectionToAdd({ text: selection, word });
    };

    const handleInputDoubleClick = (e: React.MouseEvent<HTMLInputElement>, word: Word) => {
        const input = e.currentTarget;
        const start = input.selectionStart || 0;
        const end = input.selectionEnd || 0;
        const selectedText = input.value.substring(start, end).trim();
        if (selectedText && selectedText.length >= 1) {
            setSelectionToAdd({ text: selectedText, word: word });
        }
    };

    if (showFinishedModal) {
        return (
            <div className="min-h-screen bg-black flex flex-col items-center justify-center p-8 font-['Plus_Jakarta_Sans'] relative overflow-hidden z-[100]">
                <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-purple-900/20 via-black to-black"></div>

                <div className="relative z-10 w-full max-w-sm bg-zinc-900 border border-purple-500/20 p-4 sm:p-5 rounded-3xl text-center shadow-2xl animate-float">
                    <div className="w-12 h-12 bg-purple-500/10 rounded-full flex items-center justify-center mx-auto mb-2 shadow-[0_0_20px_rgba(168,85,247,0.2)]">
                        <Trophy size={24} className="text-purple-500" strokeWidth={2} />
                    </div>

                    <h2 className="text-xl font-black text-white mb-0.5 tracking-tight">Harika Bir Set!</h2>
                    <p className="text-slate-400 font-medium text-xs mb-3 leading-relaxed">
                        <span className="text-purple-400 font-bold">{setName}</span> setindeki tüm cümleleri başarıyla çalıştın.
                    </p>

                    <div className="space-y-1.5">
                        <button
                            onClick={handleRestart}
                            className="w-full bg-white text-black py-2.5 rounded-xl font-black text-xs hover:scale-105 transition-all shadow-md active:scale-95 flex items-center justify-center gap-2"
                        >
                            <RefreshCw size={15} /> Cümleler ile Tekrar Çalış
                        </button>

                        {onGoToFlashcards && (
                            <button
                                onClick={onGoToFlashcards}
                                className="w-full py-2.5 bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 rounded-xl font-black text-xs hover:bg-yellow-500 hover:text-black transition-all active:scale-95 flex items-center justify-center gap-2"
                            >
                                <BookOpen size={15} /> Kartlar ile Çalış
                            </button>
                        )}

                        {onGoToQuiz && (
                            <button
                                onClick={onGoToQuiz}
                                className="w-full py-2.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-xl font-black text-xs hover:bg-emerald-500 hover:text-black transition-all active:scale-95 flex items-center justify-center gap-2"
                            >
                                <Zap size={15} /> Test Çöz Modülüne Geç
                            </button>
                        )}

                        <button
                            onClick={onGoHome}
                            className="w-full py-2.5 bg-zinc-900 text-slate-400 rounded-xl font-black text-xs border border-white/5 active:scale-95 transition-all hover:text-white"
                        >
                            Dashboard'a Dön
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    const containerClass = "w-full max-w-7xl px-4 md:px-8 mx-auto flex flex-col items-center";

    return (
        <div className="min-h-screen bg-black text-white font-['Plus_Jakarta_Sans'] flex flex-col">
            {/* Header */}
            <div className="sticky top-0 z-50 bg-black/80 backdrop-blur-lg border-b border-white/10 p-4 shadow-2xl">
                <div className="w-full max-w-7xl mx-auto px-4 md:px-8 flex flex-col md:flex-row justify-between items-center gap-4">
                    <div className="flex items-center gap-2 w-full md:w-auto">
                        <button onClick={onGoHome} className="p-3 bg-zinc-900 rounded-xl hover:bg-blue-600 hover:text-white transition-all border border-white/5 flex-shrink-0 group" title="Ana Sayfa">
                            <Home size={20} className="text-slate-400 group-hover:text-white" />
                        </button>
                        <div className="w-px h-8 bg-white/10 mx-2"></div>
                        <button onClick={onExit} className="p-3 bg-zinc-900 rounded-xl hover:bg-zinc-800 transition-all border border-white/5 flex-shrink-0">
                            <ArrowLeft size={20} className="text-slate-400" />
                        </button>
                        <div className="flex-1 overflow-hidden ml-2">
                            <h1 className="text-xl font-black text-white leading-tight whitespace-nowrap">{setName}</h1>
                            <div className="flex items-center gap-2 text-xs font-bold text-slate-500 uppercase tracking-widest mt-1">
                                <span>{completedCount} / {words.length} Tamamlandı</span>
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-3 w-full md:w-auto justify-end">
                        <button
                            onClick={() => setDirection(prev => prev === LanguageDirection.TR_EN ? LanguageDirection.EN_TR : LanguageDirection.TR_EN)}
                            className="flex items-center gap-2 px-4 py-3 bg-blue-600/10 text-blue-400 rounded-xl border border-blue-600/20 hover:bg-blue-600 hover:text-white transition-all font-bold text-xs uppercase tracking-widest whitespace-nowrap"
                        >
                            <Languages size={18} />
                            {direction === LanguageDirection.TR_EN ? 'TR → EN' : 'EN → TR'}
                        </button>

                        <button
                            onClick={handleManualReset}
                            className="p-3 bg-red-500/10 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-all border border-red-500/20"
                            title="İlerlemeyi Sıfırla"
                        >
                            <Eraser size={20} />
                        </button>
                    </div>
                </div>

                <div className="w-full max-w-7xl mx-auto px-4 md:px-8 mt-6">
                    <div className="w-full h-1 bg-zinc-800 rounded-full overflow-hidden">
                        <div
                            className="h-full bg-blue-500 transition-all duration-1000 ease-out shadow-[0_0_10px_#3b82f6]"
                            style={{ width: `${progressPercentage}%` }}
                        ></div>
                    </div>
                </div>
            </div>

            {/* List Content */}
            <div className="flex-1 p-4 md:p-8">
                <div className={containerClass}>

                    {/* Moving Info Banner */}
                    <div className="w-full bg-blue-900/20 border border-blue-500/30 px-5 py-3 rounded-2xl mb-8 overflow-hidden min-h-[56px] flex items-center relative">
                        <div 
                            key={activeInfoIndex} 
                            className="flex items-center gap-3 w-full animate-slideInVertical"
                        >
                            {activeInfoIndex === 0 ? (
                                <>
                                    <Info className="text-blue-400 flex-shrink-0" size={20} />
                                    <p className="text-xs md:text-sm font-semibold text-blue-200 leading-normal">
                                        Çeviri girişi doğru sağlanırsa bir sonraki cümleye geçiş otomatik gerçekleşir.
                                    </p>
                                </>
                            ) : (
                                <>
                                    <Plus className="text-blue-400 flex-shrink-0" size={20} />
                                    <p className="text-xs md:text-sm font-semibold text-blue-200 leading-normal">
                                        Öğrenmek istenen kelimeler için çift tıklama ile kelime listesine gönderilebilir.
                                    </p>
                                </>
                            )}
                        </div>
                    </div>

                    <div className="w-full space-y-4">
                        {words.map((word, index) => {
                            const state = progress[word.id] || { input: '', status: 'IDLE' };
                            const isCorrect = state.status === 'CORRECT';
                            const isWrong = state.status === 'WRONG';

                            let promptText = '';
                            let targetText = '';

                            const isTrToEn = direction === LanguageDirection.TR_EN;

                            // DİNAMİK Prompt/Target Belirleme
                            let promptLang: 'tr' | 'en' = 'tr';

                            if (isSetDataSwapped) {
                                // Data Ters: word.turkish -> EN, word.english -> TR
                                if (direction === LanguageDirection.TR_EN) {
                                    // Kullanıcı "TR -> EN" istiyor. 
                                    // Kaynak (Prompt): TR olmalı -> word.english kullanmalıyız.
                                    // Hedef (Target): EN olmalı -> word.turkish kullanmalıyız.
                                    promptText = word.english; // Veri ters olduğu için burada TR cümle var
                                    targetText = word.turkish_sentence || word.turkish; // Burada EN cümle var
                                    promptLang = 'tr';
                                } else {
                                    // Kullanıcı "EN -> TR" istiyor.
                                    // Kaynak: EN -> word.turkish
                                    // Hedef: TR -> word.english
                                    promptText = word.turkish_sentence || word.turkish;
                                    targetText = word.english;
                                    promptLang = 'en';
                                }
                            } else {
                                // Data Düz: Standart
                                if (direction === LanguageDirection.TR_EN) {
                                    // TR -> EN
                                    promptText = word.turkish_sentence || word.turkish;
                                    targetText = word.example_sentence || word.english;
                                    promptLang = 'tr';
                                } else {
                                    // EN -> TR
                                    promptText = word.example_sentence || word.english;
                                    targetText = word.turkish_sentence || word.turkish;
                                    promptLang = 'en';
                                }
                            }

                            // Konuşmacı ve Placeholder Mantığı (Prompt Dilinin TERSİ olacak)
                            // Prompt TR ise -> Hedef EN -> Konuşmacı EN, Placeholder EN.
                            // Prompt EN ise -> Hedef TR -> Konuşmacı TR, Placeholder TR.

                            const targetIsEn = promptLang === 'tr';
                            const speechLang = targetIsEn ? LanguageLocale.EN : LanguageLocale.TR;
                            const inputPlaceholder = targetIsEn ? "İngilizce çevirisi..." : "Türkçe çevirisi...";

                            return (
                                <div
                                    key={word.id}
                                    className={`group relative flex flex-col md:flex-row items-stretch bg-zinc-900 rounded-[24px] border-2 transition-all w-full
                            ${isCorrect ? 'border-emerald-500/30 bg-emerald-900/10' : isWrong ? 'border-red-500/30' : 'border-zinc-800 focus-within:border-blue-500/50'}
                        `}
                                >
                                    {/* Sol: Prompt (Soru) */}
                                    <div
                                        className="flex-1 p-4 md:p-5 border-b md:border-b-0 md:border-r border-white/5 bg-white/5 md:bg-transparent cursor-pointer hover:bg-white/5 transition-colors flex items-center"
                                        onDoubleClick={() => handlePromptDoubleClick(word)}
                                        title="Listene eklemek için çift tıkla"
                                    >
                                        <div className="w-full">
                                            <p className="text-lg md:text-xl font-bold text-slate-200 leading-snug selection:bg-blue-500 selection:text-white break-words">
                                                <span className="text-slate-500 mr-3 select-none">{index + 1}.</span>
                                                {promptText}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Sağ: Input (Cevap) */}
                                    <div className="flex-1 p-3 md:p-4 flex items-center justify-center">
                                        <div className="w-full flex items-center gap-3">
                                            <div className="relative flex-1">
                                                <textarea
                                                    key={direction} // Yön değişince input resetlenmeli
                                                    id={`study-input-${index}`}
                                                    value={state.input}
                                                    onChange={(e) => handleInputChange(word.id, e.target.value, targetText, index)}
                                                    onKeyDown={(e) => {
                                                        if (e.key === 'Enter' && !e.shiftKey) {
                                                            e.preventDefault();
                                                            handleKeyDown(e as unknown as React.KeyboardEvent<HTMLInputElement>, word.id, targetText);
                                                        }
                                                    }}
                                                    onDoubleClick={(e) => {
                                                        if (!isCorrect) {
                                                            e.stopPropagation();
                                                            return;
                                                        }
                                                        handleInputDoubleClick(e as unknown as React.MouseEvent<HTMLInputElement>, word);
                                                    }}
                                                    placeholder={inputPlaceholder}
                                                    readOnly={isCorrect}
                                                    rows={2}
                                                    className={`w-full bg-zinc-800 border border-white/10 rounded-xl pl-4 pr-24 py-3 text-base md:text-lg font-bold outline-none transition-all placeholder:text-zinc-600 shadow-inner resize-none leading-relaxed
                                            ${isCorrect ? 'text-emerald-400 bg-emerald-900/20 border-emerald-500/20 cursor-text' : 'text-white focus:border-blue-500 focus:bg-zinc-700'}
                                            ${isWrong ? 'text-red-400 border-red-500/50' : ''}
                                        `}
                                                />
                                                {/* Buton Grubu - Inputun İçinde */}
                                                <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">

                                                    {!isCorrect && (
                                                        <>
                                                            {(state.input.length > 0 || isWrong) && (
                                                                <button
                                                                    onClick={() => clearLine(word.id)}
                                                                    className="text-red-500/50 hover:bg-red-500/10 hover:text-red-400 rounded-lg p-1.5 transition-all hover:scale-110 active:scale-95"
                                                                    title="Temizle"
                                                                    tabIndex={-1}
                                                                >
                                                                    <XCircle size={18} />
                                                                </button>
                                                            )}
                                                            <button
                                                                onClick={() => {
                                                                    if (revealTimerRef.current) {
                                                                        clearTimeout(revealTimerRef.current);
                                                                        revealTimerRef.current = null;
                                                                    }
                                                                    if (confirmRevealId === word.id) {
                                                                        revealAnswerInInput(word.id, targetText);
                                                                        setConfirmRevealId(null);
                                                                    } else {
                                                                        setConfirmRevealId(word.id);
                                                                        revealTimerRef.current = setTimeout(() => {
                                                                            setConfirmRevealId(null);
                                                                            revealTimerRef.current = null;
                                                                        }, REVEAL_CONFIRM_TIMEOUT_MS);
                                                                    }
                                                                }}
                                                                className={`p-1.5 rounded-lg transition-all hover:scale-110 active:scale-95 ${
                                                                    confirmRevealId === word.id 
                                                                        ? 'text-emerald-400 bg-emerald-500/20 shadow-[0_0_10px_rgba(52,211,153,0.3)]' 
                                                                        : 'text-slate-500 hover:text-blue-400 hover:bg-blue-500/10'
                                                                }`}
                                                                title={confirmRevealId === word.id ? "Onaylamak için tekrar tıkla" : "Cevabı Göster"}
                                                                tabIndex={-1}
                                                            >
                                                                {confirmRevealId === word.id ? <CheckCircle2 size={18} /> : <Eye size={18} />}
                                                            </button>
                                                        </>
                                                    )}
                                                    {isCorrect && <CheckCircle2 className="text-emerald-500 pointer-events-none" size={20} />}
                                                </div>
                                            </div>

                                            <button
                                                onClick={() => speak(state.input, speechLang)}
                                                className="p-4 bg-zinc-800 text-slate-400 rounded-xl hover:bg-blue-600 hover:text-white transition-all active:scale-95 flex-shrink-0 border border-white/5 shadow-lg"
                                                tabIndex={-1}
                                                title={isTrToEn ? "Tersine Çevrildi: TR" : "Tersine Çevrildi: EN"}
                                            >
                                                <Volume2 size={20} />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
                <div className="h-20"></div>

                {/* Reset Confirmation Modal */}
                {showResetConfirm && (
                    <div className="fixed inset-0 z-[10005] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
                        <div className="bg-[#0a0a0a] border border-white/10 p-8 rounded-[32px] w-full max-w-md shadow-2xl relative overflow-hidden animate-scaleIn">
                            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-red-500 via-orange-500 to-yellow-500"></div>
                            <div className="w-16 h-16 bg-red-500/10 rounded-2xl flex items-center justify-center mb-6 text-red-500">
                                <Eraser size={32} />
                            </div>

                            <h3 className="text-xl font-black text-white mb-2">Sıfırla?</h3>
                            <p className="text-slate-400 font-medium mb-8 leading-relaxed">
                                Bu set için tüm ilerlemen silinecek. Baştan başlamak istediğine emin misin?
                            </p>

                            <div className="flex gap-3">
                                <button
                                    onClick={() => setShowResetConfirm(false)}
                                    className="flex-1 py-4 rounded-xl bg-zinc-900 text-slate-400 font-bold hover:bg-zinc-800 hover:text-white transition-all"
                                >
                                    Vazgeç
                                </button>
                                <button
                                    onClick={performReset}
                                    className="flex-1 py-4 rounded-xl bg-red-600 text-white font-bold hover:bg-red-500 transition-all shadow-lg shadow-red-600/20"
                                >
                                    Evet, Sıfırla
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Custom Add Word Modal */}
                {selectionToAdd && (
                    <div className="fixed inset-0 z-[20000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
                        <div className="bg-[#0a0a0a] border border-white/10 p-8 rounded-[32px] w-full max-w-md shadow-2xl relative overflow-hidden animate-scaleIn">
                            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-500 via-purple-500 to-emerald-500"></div>
                            <div className="w-16 h-16 bg-blue-500/10 rounded-2xl flex items-center justify-center mb-6 text-blue-500">
                                <Plus size={32} />
                            </div>

                            <h3 className="text-xl font-black text-white mb-2">Listeye Ekle</h3>
                            <p className="text-slate-400 font-medium mb-8 leading-relaxed">
                                <span className="text-white font-bold bg-white/10 px-2 py-0.5 rounded-md mx-1">"{selectionToAdd.text}"</span>
                                kelimesini ana çalışma listene eklemek istiyor musun?
                            </p>

                            <div className="flex gap-3">
                                <button
                                    onClick={() => setSelectionToAdd(null)}
                                    className="flex-1 py-4 rounded-xl bg-zinc-900 text-slate-400 font-bold hover:bg-zinc-800 hover:text-white transition-all disabled:opacity-50"
                                    disabled={isAddingWord}
                                >
                                    Vazgeç
                                </button>
                                <button
                                    onClick={confirmAddToLibrary}
                                    className="flex-1 py-4 rounded-xl bg-blue-600 text-white font-bold hover:bg-blue-500 transition-all shadow-lg shadow-blue-600/20 flex items-center justify-center gap-2 disabled:opacity-50"
                                    disabled={isAddingWord}
                                >
                                    {isAddingWord ? (
                                        <RefreshCw size={18} className="animate-spin" />
                                    ) : (
                                        <CheckCircle2 size={18} />
                                    )}
                                    {isAddingWord ? 'Ekleniyor...' : 'Ekle'}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Scroll to Top Button */}
            {showScrollTop && (
                <button
                    onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                    className="fixed bottom-10 left-6 md:left-[calc(50%-610px)] z-50 group flex flex-col items-center gap-2 p-3 bg-zinc-900/80 backdrop-blur-xl hover:bg-blue-600/10 border border-white/10 hover:border-blue-500/30 rounded-3xl transition-all duration-500 hover:scale-110 active:scale-95 shadow-2xl shadow-black/40"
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

export default CustomSetStudyMode;
