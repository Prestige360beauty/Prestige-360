
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Camera, 
  Upload, 
  Scissors, 
  Sparkles, 
  History, 
  ChevronRight, 
  Download, 
  Trash2, 
  CheckCircle2,
  Settings,
  AlertCircle,
  X,
  User,
  MessageSquarePlus,
  Palette,
  Save,
  Bookmark,
  RotateCcw,
  Lightbulb,
  Heart,
  Mic,
  MicOff
} from 'lucide-react';
import { HairstyleOption, GeneratedResult, ModelType, CustomStyle } from './types';
import { HAIRSTYLE_PRESETS } from './constants';
import { generateHairstyle } from './services/geminiService';

// Safe ID Generator
const generateId = () => {
  try {
    return crypto.randomUUID();
  } catch (e) {
    return Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
  }
};

const MAX_HISTORY = 10; // Prevent LocalStorage QuotaExceededError from large base64 strings

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'upload' | 'style' | 'history'>('upload');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedStyle, setSelectedStyle] = useState<HairstyleOption | null>(null);
  const [customStyleText, setCustomStyleText] = useState('');
  const [isCustomMode, setIsCustomMode] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [results, setResults] = useState<GeneratedResult[]>([]);
  const [savedCustomStyles, setSavedCustomStyles] = useState<CustomStyle[]>([]);
  const [modelType, setModelType] = useState<ModelType>(ModelType.STANDARD);
  const [error, setError] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);

  // Initialize Speech Recognition
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = false;
      recognitionRef.current.lang = 'en-US';

      recognitionRef.current.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setCustomStyleText(prev => prev + (prev ? ' ' : '') + transcript);
        setIsListening(false);
      };

      recognitionRef.current.onerror = (event: any) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
        if (event.error === 'not-allowed') {
          setError("Microphone access denied. Please enable it in your browser settings.");
        }
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }
  }, []);

  const toggleListening = () => {
    if (!recognitionRef.current) {
      setError("Speech recognition is not supported in this browser.");
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
    } else {
      setIsListening(true);
      recognitionRef.current.start();
    }
  };

  // Load from storage
  useEffect(() => {
    try {
      const savedHistory = localStorage.getItem('pmg_style_history');
      if (savedHistory) {
        const parsed = JSON.parse(savedHistory);
        if (Array.isArray(parsed)) {
          setResults(parsed.slice(0, MAX_HISTORY));
        }
      }

      const savedCustom = localStorage.getItem('pmg_custom_presets');
      if (savedCustom) {
        const parsed = JSON.parse(savedCustom);
        if (Array.isArray(parsed)) {
          setSavedCustomStyles(parsed);
        }
      }
    } catch (e) {
      console.error("Failed to load from storage", e);
    }
  }, []);

  // Save results with quota handling
  useEffect(() => {
    if (results.length > 0) {
      try {
        localStorage.setItem('pmg_style_history', JSON.stringify(results.slice(0, MAX_HISTORY)));
      } catch (e) {
        console.warn("LocalStorage full, trimming history further", e);
        try {
          localStorage.setItem('pmg_style_history', JSON.stringify(results.slice(0, 3)));
        } catch (innerE) {
          localStorage.removeItem('pmg_style_history');
        }
      }
    }
  }, [results]);

  // Save custom styles
  useEffect(() => {
    try {
      localStorage.setItem('pmg_custom_presets', JSON.stringify(savedCustomStyles));
    } catch (e) {
      console.error("Failed to save custom styles", e);
    }
  }, [savedCustomStyles]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setSelectedImage(reader.result as string);
        setActiveTab('style');
      };
      reader.onerror = () => {
        setError("Failed to read the uploaded image.");
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSelectPreset = (style: HairstyleOption) => {
    setIsCustomMode(false);
    setSelectedStyle(style);
    setCustomStyleText('');
  };

  const handleSelectCustom = () => {
    setIsCustomMode(true);
    setSelectedStyle(null);
  };

  const handleSaveCustomStyle = () => {
    if (!customStyleText.trim()) return;
    
    const newCustomStyle: CustomStyle = {
      id: generateId(),
      name: customStyleText.length > 25 ? customStyleText.substring(0, 22) + '...' : customStyleText,
      prompt: customStyleText,
      timestamp: Date.now()
    };

    setSavedCustomStyles(prev => [newCustomStyle, ...prev]);
  };

  const removeSavedCustomStyle = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setSavedCustomStyles(prev => prev.filter(s => s.id !== id));
  };

  const handleGenerate = async () => {
    if (!selectedImage) return;
    
    const finalPrompt = isCustomMode ? customStyleText : selectedStyle?.prompt;
    const finalName = isCustomMode ? `Custom: ${customStyleText.substring(0, 20)}...` : selectedStyle?.name;

    if (!finalPrompt) return;

    setError(null);
    setIsGenerating(true);

    try {
      if (modelType === ModelType.PRO) {
        const hasKey = await (window as any).aistudio.hasSelectedApiKey();
        if (!hasKey) {
          await (window as any).aistudio.openSelectKey();
        }
      }

      const processedPrompt = isCustomMode 
        ? `Change the hairstyle to: ${customStyleText}. Focus on realistic hair texture and natural integration with the face.`
        : finalPrompt;

      const resultUrl = await generateHairstyle(selectedImage, processedPrompt, modelType);
      
      const newResult: GeneratedResult = {
        id: generateId(),
        originalImage: selectedImage,
        transformedImage: resultUrl,
        styleName: finalName || 'Unknown Style',
        timestamp: Date.now()
      };

      setResults(prev => [newResult, ...prev].slice(0, MAX_HISTORY));
      setActiveTab('history');
    } catch (err: any) {
      console.error("Generation Error:", err);
      if (err.message === "API_KEY_RESET_REQUIRED") {
        setError("Professional mode session expired. Please re-authenticate.");
        await (window as any).aistudio.openSelectKey();
      } else {
        setError(err.message || "Failed to generate hairstyle. The service may be busy.");
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const clearHistory = () => {
    if (window.confirm("Are you sure you want to clear your style history?")) {
      setResults([]);
      localStorage.removeItem('pmg_style_history');
    }
  };

  const downloadResult = (dataUrl: string, name: string) => {
    try {
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `PreviewMyGlow-${name.replace(/\s+/g, '-')}-${Date.now()}.png`;
      link.click();
    } catch (e) {
      setError("Failed to download image.");
    }
  };

  const removeHistoryItem = (id: string) => {
    setResults(prev => prev.filter(r => r.id !== id));
  };

  // PMG Logo Component
  const PMGLogo = () => (
    <div className="flex items-center gap-2.5 group">
      <div className="relative">
        <div className="absolute -inset-1 bg-rose-400/20 blur-lg rounded-full group-hover:bg-rose-400/30 transition-all duration-500"></div>
        <div className="relative bg-gradient-to-br from-rose-400 to-rose-500 w-11 h-11 rounded-2xl flex items-center justify-center text-white font-black text-lg shadow-lg shadow-rose-200 ring-2 ring-white transform group-hover:scale-105 transition-all duration-300">
          PMG
        </div>
      </div>
      <div className="flex flex-col">
        <span className="text-xl md:text-2xl font-black tracking-tight text-slate-800 glow-text leading-none">Preview My Glow</span>
        <span className="text-[10px] uppercase font-bold text-rose-300 tracking-[0.2em] mt-0.5">AI Beauty Studio</span>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col min-h-screen bg-[#FFF9F9]">
      {/* Header */}
      <header className="sticky top-0 z-50 glass-effect border-b border-rose-100 px-4 py-4 md:px-8 flex justify-between items-center">
        <PMGLogo />

        <div className="flex items-center gap-2">
          <button 
            onClick={() => setModelType(prev => prev === ModelType.STANDARD ? ModelType.PRO : ModelType.STANDARD)}
            className={`px-3 py-1.5 rounded-full text-sm font-medium transition-all flex items-center gap-2 ${
              modelType === ModelType.PRO 
                ? 'bg-rose-100 text-rose-700 border border-rose-200 shadow-sm' 
                : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
            }`}
          >
            {modelType === ModelType.PRO ? <Sparkles size={14} /> : <Settings size={14} />}
            {modelType === ModelType.PRO ? 'Pro Mode' : 'Standard'}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl mx-auto w-full p-4 md:p-8">
        
        {/* Navigation Tabs */}
        <div className="flex bg-white p-1 rounded-2xl shadow-sm border border-rose-50 mb-8 max-w-md mx-auto">
          <button 
            onClick={() => setActiveTab('upload')}
            className={`flex-1 py-2 rounded-xl text-sm font-medium transition-all flex items-center justify-center gap-2 ${
              activeTab === 'upload' ? 'bg-rose-50 text-rose-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <Camera size={18} /> Upload
          </button>
          <button 
            onClick={() => setActiveTab('style')}
            disabled={!selectedImage}
            className={`flex-1 py-2 rounded-xl text-sm font-medium transition-all flex items-center justify-center gap-2 ${
              activeTab === 'style' ? 'bg-rose-50 text-rose-600 shadow-sm' : 'text-slate-400 hover:text-slate-600 disabled:opacity-30'
            }`}
          >
            <Sparkles size={18} /> Style
          </button>
          <button 
            onClick={() => setActiveTab('history')}
            className={`flex-1 py-2 rounded-xl text-sm font-medium transition-all flex items-center justify-center gap-2 ${
              activeTab === 'history' ? 'bg-rose-50 text-rose-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <History size={18} /> History
          </button>
        </div>

        {error && (
          <div className="max-w-md mx-auto mb-6 bg-red-50 border border-red-100 text-red-600 px-4 py-3 rounded-xl flex items-start gap-3 shadow-sm">
            <AlertCircle className="shrink-0 mt-0.5" size={18} />
            <div className="text-sm">
              <p className="font-semibold">Something went wrong.</p>
              <p>{error}</p>
            </div>
            <button onClick={() => setError(null)} className="ml-auto text-red-300 hover:text-red-500">
              <X size={18} />
            </button>
          </div>
        )}

        {/* Tab Content */}
        <div className="transition-all duration-300">
          
          {/* UPLOAD TAB */}
          {activeTab === 'upload' && (
            <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-500">
              <div className="text-center space-y-4">
                <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">Your Salon Transformation</h2>
                <p className="text-slate-500 max-w-lg mx-auto leading-relaxed">Upload a high-quality selfie to explore our curated hairstyle collections.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
                {/* Upload Area */}
                <div 
                  onClick={() => fileInputRef.current?.click()}
                  className="group relative cursor-pointer border-2 border-dashed border-rose-200 hover:border-rose-400 rounded-3xl p-12 transition-all hover:bg-white hover:shadow-xl bg-rose-50/20 text-center"
                >
                  {selectedImage ? (
                    <div className="relative inline-block">
                      <img 
                        src={selectedImage} 
                        alt="Preview" 
                        className="max-h-[350px] w-full object-cover rounded-2xl shadow-lg ring-4 ring-white" 
                      />
                      <div className="absolute inset-0 bg-rose-900/40 opacity-0 group-hover:opacity-100 rounded-2xl flex items-center justify-center transition-opacity">
                        <p className="text-white font-medium flex items-center gap-2">
                          <Upload size={20} /> Change Photo
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-4 py-8">
                      <div className="bg-white p-6 rounded-full shadow-md text-rose-400 group-hover:scale-110 transition-transform">
                        <Upload size={48} />
                      </div>
                      <div>
                        <p className="text-lg font-semibold text-slate-800">Drop your photo here</p>
                        <p className="text-slate-500 text-sm italic">or click to browse</p>
                      </div>
                    </div>
                  )}
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleImageUpload} 
                    accept="image/*" 
                    className="hidden" 
                  />
                </div>

                {/* Stylist Suggestions Area */}
                <div className="bg-white rounded-3xl p-8 border border-rose-100 shadow-sm space-y-6">
                  <div className="flex items-center gap-3 border-b border-rose-50 pb-4">
                    <div className="bg-rose-50 p-2 rounded-xl text-rose-400">
                      <Lightbulb size={24} />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-800 text-lg">Stylist's Pro Tips</h3>
                      <p className="text-xs text-rose-300 font-medium">For the most realistic preview</p>
                    </div>
                  </div>

                  <ul className="space-y-5">
                    <li className="flex gap-4">
                      <div className="h-6 w-6 rounded-full bg-rose-50 flex items-center justify-center shrink-0 mt-0.5">
                        <span className="text-[10px] font-bold text-rose-400">01</span>
                      </div>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        <strong className="text-slate-800">Front-Facing Light:</strong> Stand facing a window. Even lighting helps the AI blend the new hair texture perfectly with your face.
                      </p>
                    </li>
                    <li className="flex gap-4">
                      <div className="h-6 w-6 rounded-full bg-rose-50 flex items-center justify-center shrink-0 mt-0.5">
                        <span className="text-[10px] font-bold text-rose-400">02</span>
                      </div>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        <strong className="text-slate-800">Makeup Ready:</strong> <span className="text-rose-500 font-medium">If you plan on wearing makeup with your new look, upload a photo with your makeup already done.</span> This helps you see the complete vibe.
                      </p>
                    </li>
                    <li className="flex gap-4">
                      <div className="h-6 w-6 rounded-full bg-rose-50 flex items-center justify-center shrink-0 mt-0.5">
                        <span className="text-[10px] font-bold text-rose-400">03</span>
                      </div>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        <strong className="text-slate-800">Clear Hairline:</strong> For best results, tie your existing hair back or push it away from your forehead. A visible hairline allows for a seamless "virtual install."
                      </p>
                    </li>
                    <li className="flex gap-4">
                      <div className="h-6 w-6 rounded-full bg-rose-50 flex items-center justify-center shrink-0 mt-0.5">
                        <Heart size={12} className="text-rose-400" />
                      </div>
                      <p className="text-sm text-slate-600 italic">
                        The better the input photo, the more magical the transformation!
                      </p>
                    </li>
                  </ul>
                </div>
              </div>

              {selectedImage && (
                <div className="flex justify-center pt-4">
                  <button 
                    onClick={() => setActiveTab('style')}
                    className="w-full md:w-auto px-12 py-4 bg-rose-400 hover:bg-rose-500 text-white rounded-2xl font-bold shadow-lg shadow-rose-100 transition-all transform hover:-translate-y-1 active:scale-95 flex items-center justify-center gap-3"
                  >
                    Pick a Style <ChevronRight size={20} />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STYLE TAB */}
          {activeTab === 'style' && (
            <div className="animate-in slide-in-from-right-10 duration-500">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                
                {/* Style Selector Sidebar */}
                <div className="lg:col-span-8 space-y-8">
                  <div className="flex justify-between items-center">
                    <h2 className="text-2xl font-bold text-slate-800">Customize your glow</h2>
                    <span className="text-sm font-medium text-rose-400">{HAIRSTYLE_PRESETS.length + 1 + savedCustomStyles.length} Styles</span>
                  </div>

                  {/* Custom Prompt Input Section */}
                  <div className={`p-6 rounded-3xl border-2 transition-all ${isCustomMode ? 'bg-rose-50/50 border-rose-400 ring-4 ring-rose-50 shadow-lg' : 'bg-white border-rose-50 hover:border-rose-200 shadow-sm'}`}>
                    <div className="flex items-center gap-3 mb-4">
                      <div className={`p-2 rounded-xl ${isCustomMode ? 'bg-rose-400 text-white' : 'bg-rose-50 text-rose-400'}`}>
                        <MessageSquarePlus size={20} />
                      </div>
                      <div className="flex-1">
                        <h3 className={`font-bold ${isCustomMode ? 'text-rose-900' : 'text-slate-800'}`}>Bespoke Styling</h3>
                        <p className="text-xs text-slate-400">Describe or speak your perfect look</p>
                      </div>
                      {!isCustomMode && (
                        <button 
                          onClick={handleSelectCustom}
                          className="px-4 py-1.5 bg-slate-800 text-white text-xs font-bold rounded-lg hover:bg-rose-500 transition-colors"
                        >
                          Customize
                        </button>
                      )}
                    </div>
                    
                    <div className={`space-y-4 transition-all duration-300 overflow-hidden ${isCustomMode ? 'max-h-[1000px] opacity-100' : 'max-h-0 opacity-0'}`}>
                      <div className="relative group">
                        <textarea
                          value={customStyleText}
                          onChange={(e) => setCustomStyleText(e.target.value)}
                          placeholder="Example: Soft pastel pink waves reaching the mid-back..."
                          className="w-full bg-white border border-rose-100 rounded-xl p-4 text-sm focus:ring-2 focus:ring-rose-200 focus:border-rose-400 outline-none min-h-[120px] resize-none pr-24"
                        />
                        <div className="absolute top-4 right-4 flex flex-col gap-2">
                           <button 
                            onClick={toggleListening}
                            title={isListening ? "Stop Listening" : "Start Voice to Text"}
                            className={`p-2 rounded-lg transition-all shadow-sm flex items-center justify-center ${
                              isListening 
                                ? 'bg-red-500 text-white animate-pulse shadow-red-200' 
                                : 'bg-rose-50 text-rose-400 hover:bg-rose-100'
                            }`}
                          >
                            {isListening ? <MicOff size={18} /> : <Mic size={18} />}
                          </button>
                          <div className="p-2 text-rose-200">
                             <Palette size={18} />
                          </div>
                        </div>
                        {isListening && (
                          <div className="absolute bottom-4 left-4 flex items-center gap-2">
                             <div className="flex gap-1">
                               <div className="w-1 h-3 bg-rose-400 animate-bounce" style={{ animationDelay: '0ms' }}></div>
                               <div className="w-1 h-3 bg-rose-400 animate-bounce" style={{ animationDelay: '150ms' }}></div>
                               <div className="w-1 h-3 bg-rose-400 animate-bounce" style={{ animationDelay: '300ms' }}></div>
                             </div>
                             <span className="text-[10px] font-bold text-rose-400 uppercase tracking-widest">Listening...</span>
                          </div>
                        )}
                      </div>
                      
                      <div className="flex justify-between items-center">
                        <div className="flex gap-2 flex-wrap max-w-[70%]">
                          {['Champagne Blonde', 'Soft Pixie', 'Auburn Glow', 'Velvet Braid'].map(tag => (
                            <button 
                              key={tag}
                              onClick={() => setCustomStyleText(tag)}
                              className="px-3 py-1 bg-white border border-rose-100 text-[10px] font-bold text-rose-400 rounded-full hover:border-rose-400 hover:bg-rose-50 transition-colors"
                            >
                              + {tag}
                            </button>
                          ))}
                        </div>
                        <button 
                          onClick={handleSaveCustomStyle}
                          disabled={!customStyleText.trim()}
                          className="flex items-center gap-2 px-4 py-2 bg-rose-100 text-rose-600 text-xs font-bold rounded-xl hover:bg-rose-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Save size={14} /> Save Style
                        </button>
                      </div>

                      {/* Saved Custom Styles List */}
                      {savedCustomStyles.length > 0 && (
                        <div className="mt-6 pt-6 border-t border-rose-100">
                          <h4 className="text-xs font-bold text-rose-300 uppercase tracking-widest mb-4 flex items-center gap-2">
                            <Bookmark size={12} /> Personal Collection
                          </h4>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {savedCustomStyles.map((saved) => (
                              <div
                                key={saved.id}
                                onClick={() => setCustomStyleText(saved.prompt)}
                                className={`group flex items-center justify-between p-3 rounded-xl border border-rose-50 bg-white hover:border-rose-200 cursor-pointer transition-all ${customStyleText === saved.prompt ? 'ring-2 ring-rose-400 ring-offset-1' : ''}`}
                              >
                                <div className="flex items-center gap-2 truncate">
                                  <div className="p-1.5 bg-rose-50 text-rose-300 rounded-lg shrink-0">
                                    <Palette size={14} />
                                  </div>
                                  <span className="text-xs font-medium text-slate-700 truncate">{saved.name}</span>
                                </div>
                                <button 
                                  onClick={(e) => removeSavedCustomStyle(e, saved.id)}
                                  className="p-1.5 text-rose-100 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all"
                                >
                                  <X size={14} />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h3 className="text-lg font-bold text-slate-700">Signature Styles</h3>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      {HAIRSTYLE_PRESETS.map((style) => (
                        <button
                          key={style.id}
                          onClick={() => handleSelectPreset(style)}
                          className={`group relative flex flex-col items-start p-4 rounded-2xl border-2 transition-all text-left ${
                            selectedStyle?.id === style.id 
                              ? 'bg-rose-50 border-rose-400 ring-2 ring-rose-50 shadow-md' 
                              : 'bg-white border-rose-50 hover:border-rose-200 shadow-sm'
                          }`}
                        >
                          <div className={`p-2 rounded-xl mb-3 transition-colors ${
                            selectedStyle?.id === style.id ? 'bg-rose-400 text-white' : 'bg-rose-50 text-rose-400'
                          }`}>
                            <Scissors size={20} />
                          </div>
                          <h3 className={`font-bold text-sm mb-1 ${selectedStyle?.id === style.id ? 'text-rose-900' : 'text-slate-700'}`}>
                            {style.name}
                          </h3>
                          <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                            {style.description}
                          </p>
                          {selectedStyle?.id === style.id && (
                            <div className="absolute top-3 right-3 text-rose-500">
                              <CheckCircle2 size={16} />
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Preview Panel */}
                <div className="lg:col-span-4 sticky top-24">
                  <div className="bg-white rounded-3xl shadow-xl border border-rose-50 p-6 space-y-6">
                    <div className="relative aspect-square rounded-2xl overflow-hidden bg-rose-50/20 border border-rose-100">
                      {isGenerating ? (
                        <div className="absolute inset-0 flex flex-col items-center justify-center p-8 bg-white/90 backdrop-blur-sm z-10 text-center">
                          <div className="w-16 h-16 border-4 border-rose-400 border-t-transparent rounded-full animate-spin mb-4"></div>
                          <h3 className="text-lg font-bold text-slate-900 mb-2">Styling...</h3>
                          <p className="text-xs text-rose-400 italic">Mixing colors and shaping layers.</p>
                        </div>
                      ) : null}
                      
                      <img 
                        src={selectedImage || 'https://picsum.photos/400/400'} 
                        alt="Current" 
                        className={`w-full h-full object-cover transition-opacity duration-300 ${isGenerating ? 'opacity-30' : 'opacity-100'}`}
                        onError={(e) => { (e.currentTarget as HTMLImageElement).src = 'https://picsum.photos/400/400'; }}
                      />
                    </div>

                    <div className="space-y-4">
                      {(selectedStyle || (isCustomMode && customStyleText.trim())) ? (
                        <div className="bg-rose-50/30 rounded-xl p-4 border border-rose-100">
                          <span className="text-[10px] uppercase font-bold text-rose-400 tracking-wider">Confirmed Choice</span>
                          <h4 className="font-bold text-slate-800">
                            {isCustomMode ? 'Custom Look' : selectedStyle?.name}
                          </h4>
                        </div>
                      ) : (
                        <div className="bg-rose-50/20 rounded-xl p-4 border border-rose-50 text-rose-300 text-sm italic">
                          Pick a look from the lab.
                        </div>
                      )}

                      {modelType === ModelType.PRO && (
                        <div className="p-3 bg-amber-50/50 rounded-xl border border-amber-100 text-[11px] text-amber-700 flex items-start gap-2">
                          <Sparkles size={14} className="shrink-0 mt-0.5" />
                          <p><strong>Pro Mode:</strong> Higher fidelity textures.</p>
                        </div>
                      )}

                      <div className="flex gap-3">
                        <button 
                          onClick={handleGenerate}
                          disabled={(!selectedStyle && (!isCustomMode || !customStyleText.trim())) || isGenerating}
                          className="flex-1 py-4 bg-rose-400 hover:bg-rose-500 disabled:bg-slate-200 disabled:cursor-not-allowed text-white rounded-2xl font-bold shadow-lg shadow-rose-100 transition-all flex items-center justify-center gap-2 group"
                        >
                          {isGenerating ? 'Processing...' : (
                            <>
                              Transform <Sparkles className="group-hover:animate-pulse" size={18} />
                            </>
                          )}
                        </button>
                        
                        {(error || results.length > 0) && !isGenerating && (
                          <button 
                            onClick={handleGenerate}
                            title="Retry"
                            className="p-4 bg-rose-50 hover:bg-rose-100 text-rose-400 rounded-2xl font-bold border border-rose-100 transition-all flex items-center justify-center"
                          >
                            <RotateCcw size={20} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* HISTORY TAB */}
          {activeTab === 'history' && (
            <div className="animate-in slide-in-from-bottom-10 duration-500">
              <div className="flex justify-between items-center mb-8">
                <div>
                  <h2 className="text-3xl font-bold text-slate-900 tracking-tight">Your Gallery</h2>
                  <p className="text-slate-500">A timeline of your style evolution.</p>
                </div>
                {results.length > 0 && (
                  <button 
                    onClick={clearHistory}
                    className="flex items-center gap-2 text-rose-400 hover:text-rose-600 font-medium px-4 py-2 rounded-xl hover:bg-rose-50 transition-colors"
                  >
                    <Trash2 size={18} /> Wipe Clean
                  </button>
                )}
              </div>

              {results.length === 0 ? (
                <div className="max-w-md mx-auto text-center py-24 space-y-6">
                  <div className="bg-rose-50 w-24 h-24 rounded-full flex items-center justify-center mx-auto text-rose-200">
                    <History size={48} />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-slate-800">Your gallery is empty</h3>
                    <p className="text-slate-500">Transform your first photo to see it here!</p>
                  </div>
                  <button 
                    onClick={() => setActiveTab('upload')}
                    className="px-8 py-3 bg-rose-400 text-white rounded-xl font-semibold shadow-lg shadow-rose-100 hover:bg-rose-500 transition-all"
                  >
                    Start Styling
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {results.map((result) => (
                    <div key={result.id || Math.random()} className="group bg-white rounded-3xl shadow-sm border border-rose-50 overflow-hidden hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
                      <div className="relative aspect-[4/3] flex">
                        <div className="w-1/2 overflow-hidden border-r border-rose-50">
                          <img 
                            src={result.originalImage} 
                            className="w-full h-full object-cover" 
                            alt="Before" 
                          />
                          <div className="absolute top-2 left-2 bg-slate-900/60 backdrop-blur-md text-white text-[10px] px-2 py-1 rounded-lg uppercase font-bold tracking-widest">Original</div>
                        </div>
                        <div className="w-1/2 overflow-hidden">
                          <img 
                            src={result.transformedImage} 
                            className="w-full h-full object-cover" 
                            alt="After"
                          />
                          <div className="absolute top-2 right-2 bg-rose-400 text-white text-[10px] px-2 py-1 rounded-lg uppercase font-bold tracking-widest">Styled</div>
                        </div>
                      </div>
                      
                      <div className="p-5">
                        <div className="flex justify-between items-start mb-4">
                          <div className="flex-1 min-w-0 pr-4">
                            <h4 className="font-bold text-lg text-slate-800 truncate">{result.styleName}</h4>
                            <p className="text-xs text-slate-400">{result.timestamp ? new Date(result.timestamp).toLocaleDateString() : 'Date unknown'}</p>
                          </div>
                          <div className="flex gap-1 shrink-0">
                             <button 
                                onClick={() => downloadResult(result.transformedImage, result.styleName)}
                                className="p-2.5 bg-rose-50 hover:bg-rose-100 text-rose-400 rounded-xl transition-colors shadow-sm"
                                title="Download"
                              >
                                <Download size={18} />
                              </button>
                              <button 
                                onClick={() => removeHistoryItem(result.id)}
                                className="p-2.5 bg-rose-50 hover:bg-red-50 text-rose-200 hover:text-red-400 rounded-xl transition-colors"
                                title="Delete"
                              >
                                <Trash2 size={18} />
                              </button>
                          </div>
                        </div>
                        <button 
                          onClick={() => {
                            setSelectedImage(result.originalImage);
                            setActiveTab('style');
                          }}
                          className="w-full py-2.5 bg-rose-50/50 hover:bg-rose-50 text-rose-400 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2 border border-rose-100"
                        >
                          Revise Style <ChevronRight size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-rose-50 bg-white p-6 mt-auto">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4 text-slate-400 text-xs">
          <div className="flex items-center gap-2 font-medium">
            <User size={16} className="text-rose-200" /> <span>Built with Gemini 2.5 Flash</span>
          </div>
          <p>© 2024 Preview My Glow Studio. Elegance in Every Pixel.</p>
          <div className="flex gap-6">
            <a href="https://ai.google.dev/gemini-api/docs/billing" className="text-rose-300 font-semibold hover:text-rose-400 flex items-center gap-1" target="_blank" rel="noopener noreferrer">
              <Settings size={14} /> Billing
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
