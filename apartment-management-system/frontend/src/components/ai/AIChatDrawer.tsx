import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import apiClient from '../../services/api.client';
import { useAuth } from '../../context/AuthContext';
import { useVoiceAssistant } from '../../hooks/useVoiceAssistant';
import { SUPPORTED_LANGUAGES } from '../../i18n';
import { LanguageSelector } from '../layout/LanguageSelector';
import {
  Bot,
  Send,
  X,
  Trash2,
  Loader2,
  User,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Cpu,
  Key,
  ExternalLink,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  Mic,
  MicOff,
  Volume2,
  Square,
  Globe,
} from 'lucide-react';

interface AIChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ToolExecutionInfo {
  tool: string;
  args: any;
  resultSummary: string;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: Date;
  toolCalls?: ToolExecutionInfo[];
  isFallback?: boolean;
}

export const AIChatDrawer: React.FC<AIChatDrawerProps> = ({ isOpen, onClose }) => {
  const { user, language } = useAuth();
  const { t, i18n } = useTranslation();

  const activeLangCode = language || i18n.language || 'en';
  const currentLang =
    SUPPORTED_LANGUAGES.find((l) => l.code === activeLangCode) || SUPPORTED_LANGUAGES[0];

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'init-1',
      sender: 'assistant',
      text: t('ai.welcomeMessage'),
      timestamp: new Date(),
    },
  ]);

  // Sync welcome message if conversation is clean and language changes
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'init-1') {
        return [
          {
            id: 'init-1',
            sender: 'assistant',
            text: t('ai.welcomeMessage'),
            timestamp: new Date(),
          },
        ];
      }
      return prev;
    });
  }, [activeLangCode, t]);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});
  const [aiStatus, setAiStatus] = useState<{ isAvailable: boolean; model: string } | null>(null);

  // Gemini API Key Configuration State
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [modelInput, setModelInput] = useState('gemini-1.5-flash');
  const [showKeyText, setShowKeyText] = useState(false);
  const [isSavingKey, setIsSavingKey] = useState(false);
  const [keyConfigMessage, setKeyConfigMessage] = useState<{
    text: string;
    type: 'success' | 'error';
  } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Voice Assistant Hook (Speech-to-Text & Text-to-Speech)
  const {
    isListening,
    interimTranscript,
    sttError,
    startListening,
    stopListening,
    clearSttError,
    currentlySpeakingId,
    speakText,
    stopSpeaking,
  } = useVoiceAssistant({
    currentLanguageCode: activeLangCode,
    onTranscriptChange: (recognizedText) => {
      setInput((prev) => (prev ? `${prev} ${recognizedText}` : recognizedText));
    },
  });

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const fetchAiStatus = () => {
    apiClient
      .get('/ai/status')
      .then((res) => {
        if (res.data?.success) {
          setAiStatus(res.data.data);
          if (res.data.data.model) {
            setModelInput(res.data.data.model);
          }
        }
      })
      .catch(() => {
        // Non-critical status lookup failure
      });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
      fetchAiStatus();
    } else {
      stopSpeaking();
      stopListening();
    }
  }, [messages, isOpen, stopListening, stopSpeaking]);

  const handleSaveApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKeyInput.trim()) return;

    setIsSavingKey(true);
    setKeyConfigMessage(null);

    try {
      const res = await apiClient.post('/ai/configure-key', {
        apiKey: apiKeyInput.trim(),
        model: modelInput.trim(),
      });

      if (res.data?.success) {
        setKeyConfigMessage({
          text: 'Google Gemini API key activated successfully!',
          type: 'success',
        });
        setAiStatus(res.data.data);
        setTimeout(() => {
          setIsConfigOpen(false);
          setKeyConfigMessage(null);
        }, 1500);
      }
    } catch (err: any) {
      setKeyConfigMessage({
        text:
          err.response?.data?.message ||
          'Failed to activate Gemini API key. Please check the key.',
        type: 'error',
      });
    } finally {
      setIsSavingKey(false);
    }
  };

  if (!isOpen) return null;

  // Role & Language-tailored prompt suggestions
  const getSuggestions = () => {
    if (activeLangCode === 'kn') {
      switch (user?.role) {
        case 'ADMIN':
          return [
            'ಬಾಕಿ ಇರುವ ನಿರ್ವಹಣಾ ಶುಲ್ಕಗಳ ಪಟ್ಟಿ ನೀಡಿ',
            'ನೋಟಿಸ್‌ಗಳನ್ನು ಯಾರು ಪರಿಶೀಲಿಸಿದ್ದಾರೆ?',
            'ಸಿಬ್ಬಂದಿ ರಜೆ ಅರ್ಜಿಗಳ ವಿವರ ತೋರಿಸಿ',
            'ಸಿಬ್ಬಂದಿ ವೇತನ ಸ್ಥಿತಿ ಏನು?',
          ];
        case 'RESIDENT':
          return [
            'ನನ್ನ ಬಾಕಿ ನಿರ್ವಹಣಾ ಶುಲ್ಕ ಎಷ್ಟು?',
            'ನನ್ನ ಇತ್ತೀಚಿನ ಪಾವತಿ ರಶೀದಿಗಳು',
            'ಇಂದು ಯಾವುದಾದರೂ ತುರ್ತು ನೋಟಿಸ್ ಇದೆಯೇ?',
            'ಸಮುದಾಯ ಹಾಲ್ ಬುಕಿಂಗ್ ವಿವರ ತಿಳಿಸಿ',
          ];
        case 'STAFF':
          return [
            'ನನ್ನ ರಜೆ ಅರ್ಜಿ ಅನುಮೋದನೆಯಾಗಿದೆಯೇ?',
            'ನನ್ನ ವೇತನ ಸ್ಥಿತಿ ಏನು?',
            'ನನಗೆ ನಿಯೋಜಿಸಲಾದ ಕಾರ್ಯಗಳು ಯಾವುವು?',
            'ಈ ವಾರದ ನನ್ನ ಹಾಜರಾತಿ ತೋರಿಸಿ',
          ];
        case 'SECURITY':
          return [
            'ಪ್ರಸ್ತುತ ಆವರಣದಲ್ಲಿ ಎಷ್ಟು ಸಂದರ್ಶಕರಿದ್ದಾರೆ?',
            'ಗೇಟ್‌ನಲ್ಲಿರುವ ಕೊರಿಯರ್ ಪಾರ್ಸಲ್‌ಗಳು',
            'ನನ್ನ ರಜೆ ಅರ್ಜಿ ಸ್ಥಿತಿ ಏನು?',
            'ಇಂದಿನ ಕರ್ತವ್ಯದ ವಿವರಗಳು',
          ];
        default:
          return ['ನನ್ನ ಪ್ರೊಫೈಲ್ ವಿವರಗಳು', 'ಸೊಸೈಟಿ ಸೌಲಭ್ಯಗಳ ಪಟ್ಟಿ'];
      }
    }

    if (activeLangCode === 'hi') {
      switch (user?.role) {
        case 'ADMIN':
          return [
            'लंबित मेंटेनेंस भुगतान सूची दिखाएं',
            'किसने नोटिस देखा है विवरण दें',
            'कर्मचारियों के अवकाश आवेदन दिखाएं',
            'कर्मचारियों का वेतन वितरण स्थिति क्या है?',
          ];
        case 'RESIDENT':
          return [
            'मेरा कुल बकाया मेंटेनेंस कितना है?',
            'मेरे हालिया भुगतान लेनदेन दिखाएं',
            'क्या आज कोई आपातकालीन सूचना है?',
            'क्लबहाउस बुकिंग शुल्क क्या है?',
          ];
        case 'STAFF':
          return [
            'क्या मेरी छुट्टी स्वीकृत हुई है?',
            'मेरा वेतन भुगतान स्थिति क्या है?',
            'मुझे सौंपे गए कार्य आदेश दिखाएं',
            'इस सप्ताह की मेरी उपस्थिति दिखाएं',
          ];
        case 'SECURITY':
          return [
            'परिसर में कितने आगंतुक मौजूद हैं?',
            'गेट पर रखे पार्सल दिखाएं',
            'मेरी छुट्टी की स्थिति क्या है?',
            'आज के कार्यक्रम की सूची',
          ];
        default:
          return ['मेरी प्रोफ़ाइल विवरण', 'सोसाइटी सुविधाओं की सूची'];
      }
    }

    if (activeLangCode === 'ta') {
      switch (user?.role) {
        case 'ADMIN':
          return [
            'நிலுவையில் உள்ள பராமரிப்பு கட்டண பட்டியல்',
            'பணியாளர் விடுப்பு விண்ணப்ப நிலை',
            'மாதாந்திர பராமரிப்பு வசூல் எவ்வளவு?',
          ];
        case 'RESIDENT':
          return [
            'எனது நிலுவை பராமரிப்பு தொகை எவ்வளவு?',
            'எனது சமீபத்திய கட்டண பரிவர்த்தனைகள்',
            'இன்றைய அவசர அறிவிப்புகள் ஏதேனும் உண்டா?',
          ];
        case 'STAFF':
          return [
            'எனது விடுப்பு அங்கீகரிக்கப்பட்டதா?',
            'எனது சம்பள நிலை என்ன?',
            'எனக்கு ஒதுக்கப்பட்ட பணிகள்',
          ];
        case 'SECURITY':
          return [
            'தற்போது எத்தனை பார்வையாளர்கள் உள்ளனர்?',
            'வாயிலில் உள்ள கூரியர் பார்சல்கள்',
          ];
        default:
          return ['என் சுயவிவரம்', 'வசதிகள் பட்டியல்'];
      }
    }

    if (activeLangCode === 'te') {
      switch (user?.role) {
        case 'ADMIN':
          return [
            'పెండింగ్ మెయింటెనెన్స్ చెల్లింపుల జాబితా',
            'సిబ్బంది సెలవు దరఖాస్తుల స్థితి',
            'ఈ నెల సిబ్బంది జీతాల స్థితి ఏమిటి?',
          ];
        case 'RESIDENT':
          return [
            'నా పెండింగ్ నిర్వహణ బకాయి ఎంత?',
            'నా తాజా చెల్లింపు లావాదేవీలు',
            'ఈరోజు ఏదైనా అత్యవసర నోటీస్ ఉందా?',
          ];
        case 'STAFF':
          return [
            'నా సెలవు ఆమోదించబడిందా?',
            'నా జీతం చెల్లింపు స్థితి ఏమిటి?',
            'నాకు కేటాయించిన పనులు ఏమిటి?',
          ];
        case 'SECURITY':
          return [
            'ప్రస్తుతం ఎంతమంది సందర్శకులు ఉన్నారు?',
            'గేట్ వద్ద ఉన్న కొరియర్ పార్సెల్స్',
          ];
        default:
          return ['నా ప్రొఫైల్ వివరాలు', 'సౌకర్యాల జాబితా'];
      }
    }

    // Default English suggestions
    switch (user?.role) {
      case 'ADMIN':
        return [
          'Give me the pending maintenance payment list',
          'Which notices have been acknowledged and by whom?',
          'Show staff leave applications and approval status',
          'What is this month’s staff salary disbursement status?',
        ];
      case 'RESIDENT':
        return [
          'What is my current pending maintenance balance?',
          'Is my notice acknowledged or not?',
          'Show my recent payment transactions',
          'Are there any emergency alerts or circulars today?',
        ];
      case 'STAFF':
        return [
          'Is my sick leave approved or pending?',
          'What is my salary payout status?',
          'Show my shift attendance this week',
          'What open maintenance work orders are assigned to me?',
        ];
      case 'SECURITY':
        return [
          'Is my leave request approved or pending?',
          'How many visitors are currently inside the premises?',
          'Show parcels currently held at the security gate',
          'Are there any emergency security circulars today?',
        ];
      default:
        return [
          'What is my user profile details?',
          'List community facilities and booking fees.',
        ];
    }
  };

  const handleSendPrompt = async (promptText: string) => {
    if (!promptText.trim() || isLoading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: promptText.trim(),
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const response = await apiClient.post('/ai/chat', {
        prompt: promptText.trim(),
        language: activeLangCode,
        history: messages
          .filter((m) => m.id !== 'init-1')
          .map((m) => ({
            role: m.sender === 'assistant' ? 'model' : 'user',
            content: m.text,
          })),
      });

      const data = response.data?.data;
      const aiReply = data?.reply || 'Data query processed successfully.';
      const toolCalls = data?.toolCallsExecuted || [];
      const isFallback = data?.isFallback || false;

      const aiMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        sender: 'assistant',
        text: aiReply,
        timestamp: new Date(),
        toolCalls,
        isFallback,
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch (err: any) {
      console.error('Failed to communicate with AI endpoint:', err);
      setErrorMessage(
        err.response?.data?.message ||
          'AI service is temporarily unavailable. Please try again later.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSendPrompt(input);
  };

  const toggleTools = (msgId: string) => {
    setExpandedTools((prev) => ({ ...prev, [msgId]: !prev[msgId] }));
  };

  const handleClear = () => {
    stopSpeaking();
    setMessages([
      {
        id: 'init-1',
        sender: 'assistant',
        text: t('ai.welcomeMessage'),
        timestamp: new Date(),
      },
    ]);
    setErrorMessage(null);
  };

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full max-w-lg bg-white shadow-2xl flex flex-col border-l border-slate-200 animate-in slide-in-from-right duration-200">
      {/* Header */}
      <div className="h-16 px-4 bg-gradient-to-r from-slate-900 via-sky-950 to-slate-900 text-white flex items-center justify-between border-b border-slate-800 shadow-sm">
        <div className="flex items-center space-x-2.5">
          <div className="p-2 bg-sky-500/20 rounded-xl text-sky-400 border border-sky-500/30">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold tracking-tight">{t('ai.title')}</h3>
              {aiStatus?.isAvailable ? (
                <span className="flex items-center gap-1 text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-500/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  {t('ai.liveGemini')}
                </span>
              ) : (
                <button
                  onClick={() => setIsConfigOpen(true)}
                  className="flex items-center gap-1 text-[10px] font-semibold bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full border border-amber-500/30 hover:bg-amber-500/30 transition-colors cursor-pointer"
                >
                  <Key className="w-2.5 h-2.5" />
                  {t('ai.configureKey')}
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <span>
                {t('common.role')}: <strong className="text-slate-300">{user?.role}</strong>
              </span>
              <span>•</span>
              <span className="text-sky-300 font-semibold flex items-center gap-1">
                <Globe className="w-3 h-3 text-sky-400" />
                {currentLang.nativeName}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-1">
          {/* Direct Language Switcher Inside Chat Header */}
          <LanguageSelector variant="compact" />

          <button
            onClick={() => setIsConfigOpen(!isConfigOpen)}
            title={t('ai.configureKey')}
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              isConfigOpen
                ? 'bg-sky-500/30 text-sky-300'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Key className="w-4 h-4" />
          </button>
          <button
            onClick={handleClear}
            title={t('ai.clearChat')}
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Expandable Gemini API Key Configuration Panel */}
      {isConfigOpen && (
        <div className="p-4 bg-slate-900 border-b border-slate-800 text-white animate-in slide-in-from-top duration-150">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Key className="w-4 h-4 text-sky-400" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                {t('ai.configureKey')}
              </h4>
            </div>
            <button
              onClick={() => setIsConfigOpen(false)}
              className="text-slate-400 hover:text-white text-xs cursor-pointer"
            >
              ✕
            </button>
          </div>

          <form onSubmit={handleSaveApiKey} className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                {t('ai.apiKey')}
              </label>
              <div className="relative">
                <input
                  type={showKeyText ? 'text' : 'password'}
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="Paste AIzaSy... key here"
                  className="w-full px-3 py-2 pr-10 text-xs bg-slate-800 border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                <button
                  type="button"
                  onClick={() => setShowKeyText(!showKeyText)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  {showKeyText ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex-1">
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  {t('ai.model')}
                </label>
                <select
                  value={modelInput}
                  onChange={(e) => setModelInput(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-sky-500 cursor-pointer"
                >
                  <option value="gemini-1.5-flash">gemini-1.5-flash (Fast & Multilingual)</option>
                  <option value="gemini-2.0-flash">gemini-2.0-flash (Next-Gen)</option>
                  <option value="gemini-1.5-pro">gemini-1.5-pro (Advanced Reasoning)</option>
                </select>
              </div>
              <div className="pt-4">
                <button
                  type="submit"
                  disabled={!apiKeyInput.trim() || isSavingKey}
                  className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-white flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                >
                  {isSavingKey ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  {t('ai.saveKey')}
                </button>
              </div>
            </div>

            {keyConfigMessage && (
              <div
                className={`text-[11px] px-3 py-1.5 rounded-md flex items-center gap-1.5 ${
                  keyConfigMessage.type === 'success'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                }`}
              >
                {keyConfigMessage.type === 'success' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                )}
                <span>{keyConfigMessage.text}</span>
              </div>
            )}

            <div className="pt-1 flex items-center justify-between text-[10px] text-slate-400 border-t border-slate-800">
              <span>Don't have a key?</span>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-sky-400 hover:underline flex items-center gap-1"
              >
                Get free key from Google AI Studio <ExternalLink className="w-2.5 h-2.5" />
              </a>
            </div>
          </form>
        </div>
      )}

      {/* Messages View Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
        {!aiStatus?.isAvailable && (
          <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl text-sky-950 text-xs flex items-start gap-2.5 shadow-2xs">
            <Key className="w-4 h-4 text-sky-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold text-sky-950">Google Gemini Multilingual Assistant</p>
              <p className="text-[11px] text-sky-800 mt-0.5">
                ApartAI is currently operating in direct database mode. To enable conversational reasoning in Kannada, Hindi, Tamil, Telugu, and other languages, connect your free Gemini API key.
              </p>
              <button
                onClick={() => setIsConfigOpen(true)}
                className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:text-sky-900 underline cursor-pointer"
              >
                Click here to configure API key →
              </button>
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex items-start gap-2.5 ${
              m.sender === 'user' ? 'justify-end' : 'justify-start'
            }`}
          >
            {m.sender === 'assistant' && (
              <div className="w-7 h-7 rounded-xl bg-sky-600 text-white flex items-center justify-center flex-shrink-0 text-xs font-bold shadow-sm">
                <Bot className="w-4 h-4" />
              </div>
            )}

            <div className={`max-w-[85%] space-y-2`}>
              <div
                className={`rounded-2xl px-4 py-3 text-sm shadow-sm ${
                  m.sender === 'user'
                    ? 'bg-sky-600 text-white rounded-tr-none'
                    : 'bg-white text-slate-800 border border-slate-200 rounded-tl-none'
                }`}
              >
                <div className="whitespace-pre-wrap leading-relaxed">{m.text}</div>

                {/* Message Footer: Voice Speaker Button & Timestamp */}
                <div className="flex items-center justify-between text-[10px] mt-2 pt-1 border-t border-slate-100">
                  {m.sender === 'assistant' ? (
                    <button
                      type="button"
                      onClick={() => speakText(m.text, m.id)}
                      title={
                        currentlySpeakingId === m.id
                          ? t('ai.stopReading')
                          : t('ai.readAloud')
                      }
                      className="flex items-center gap-1 px-2 py-0.5 rounded-md hover:bg-slate-100 text-slate-500 hover:text-sky-600 transition-colors cursor-pointer"
                    >
                      {currentlySpeakingId === m.id ? (
                        <span className="flex items-center gap-1 text-sky-600 font-semibold animate-pulse">
                          <Square className="w-3 h-3 fill-current" />
                          <span>{t('ai.stopReading')}</span>
                        </span>
                      ) : (
                        <span className="flex items-center gap-1">
                          <Volume2 className="w-3 h-3" />
                          <span>{t('ai.readAloud')}</span>
                        </span>
                      )}
                    </button>
                  ) : (
                    <div />
                  )}

                  <span
                    className={
                      m.sender === 'user' ? 'text-sky-200' : 'text-slate-400'
                    }
                  >
                    {m.timestamp.toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              </div>

              {/* Tool Execution Diagnostic Badges */}
              {m.toolCalls && m.toolCalls.length > 0 && (
                <div className="bg-slate-100 rounded-xl p-2.5 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                    <span className="flex items-center gap-1">
                      <Cpu className="w-3.5 h-3.5 text-sky-600" />
                      {m.toolCalls.length > 1
                        ? t('ai.executedToolsPlural')
                        : t('ai.executedTools')}{' '}
                      ({m.toolCalls.length})
                    </span>
                    <button
                      onClick={() => toggleTools(m.id)}
                      className="text-sky-600 hover:text-sky-700 flex items-center text-[10px] cursor-pointer"
                    >
                      {expandedTools[m.id] ? (
                        <>
                          {t('ai.hide')} <ChevronUp className="w-3 h-3 ml-0.5" />
                        </>
                      ) : (
                        <>
                          {t('ai.details')} <ChevronDown className="w-3 h-3 ml-0.5" />
                        </>
                      )}
                    </button>
                  </div>

                  {expandedTools[m.id] && (
                    <div className="space-y-1.5 pt-1">
                      {m.toolCalls.map((t, idx) => (
                        <div
                          key={idx}
                          className="text-[11px] bg-white p-2 rounded-lg border border-slate-200"
                        >
                          <div className="font-mono font-bold text-sky-700">{t.tool}()</div>
                          <div className="text-slate-500 text-[10px] mt-0.5 truncate">
                            Args: {JSON.stringify(t.args)}
                          </div>
                          <div className="text-slate-600 text-[10px] mt-0.5 line-clamp-2">
                            Output: {t.resultSummary}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {m.sender === 'user' && (
              <div className="w-7 h-7 rounded-xl bg-slate-800 text-white flex items-center justify-center flex-shrink-0 text-xs font-bold shadow-sm">
                <User className="w-4 h-4" />
              </div>
            )}
          </div>
        ))}

        {isLoading && (
          <div className="flex items-start gap-2.5">
            <div className="w-7 h-7 rounded-xl bg-sky-600 text-white flex items-center justify-center flex-shrink-0 shadow-sm animate-pulse">
              <Bot className="w-4 h-4" />
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-none p-3 shadow-sm flex items-center space-x-2 text-xs text-slate-600">
              <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
              <span>{t('ai.querying')}</span>
            </div>
          </div>
        )}

        {errorMessage && (
          <div className="p-3.5 text-xs bg-rose-50 text-rose-800 border border-rose-200 rounded-xl">
            {errorMessage}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Quick Inquiries */}
      <div className="px-4 py-2.5 bg-slate-100/70 border-t border-slate-200">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 mb-1.5">
          <Sparkles className="w-3.5 h-3.5 text-sky-600" />
          <span>{t('ai.suggestedInquiries')}:</span>
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
          {getSuggestions().map((suggestion, idx) => (
            <button
              key={idx}
              disabled={isLoading}
              onClick={() => handleSendPrompt(suggestion)}
              className="text-[11px] bg-white border border-slate-300 hover:border-sky-500 hover:text-sky-600 text-slate-700 px-3 py-1 rounded-full whitespace-nowrap shadow-2xs transition-colors font-medium flex-shrink-0 disabled:opacity-50 cursor-pointer"
            >
              {suggestion}
            </button>
          ))}
        </div>
      </div>

      {/* Input & Voice Assistant Area */}
      <form
        onSubmit={handleSubmit}
        className="p-3 bg-white border-t border-slate-200 space-y-2"
      >
        {/* Active Speech Recognition Banner */}
        {isListening && (
          <div className="px-3 py-2 bg-gradient-to-r from-sky-50 to-indigo-50 border border-sky-300 rounded-xl flex items-center justify-between text-xs text-sky-900 animate-in fade-in">
            <div className="flex items-center gap-2 min-w-0">
              <span className="relative flex h-2.5 w-2.5 flex-shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500"></span>
              </span>
              <span className="font-bold flex-shrink-0">
                {t('ai.micListening')} ({currentLang.nativeName}):
              </span>
              <span className="italic text-slate-600 truncate">
                {interimTranscript ? `"${interimTranscript}"` : '...'}
              </span>
            </div>
            <button
              type="button"
              onClick={stopListening}
              className="ml-2 px-2.5 py-0.5 text-[11px] font-bold bg-rose-500 text-white rounded-lg hover:bg-rose-600 flex-shrink-0 cursor-pointer"
            >
              {t('ai.micStop')}
            </button>
          </div>
        )}

        {/* STT Error Notice */}
        {sttError && (
          <div className="px-3 py-1.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-xs text-rose-700 animate-in fade-in">
            <span>{sttError}</span>
            <button
              type="button"
              onClick={clearSttError}
              className="font-bold text-slate-400 hover:text-slate-600 ml-2 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t('ai.inputPlaceholder')}
            className="flex-1 px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 focus:bg-white transition-all placeholder:text-slate-400"
          />

          {/* Voice Input Button */}
          <button
            type="button"
            onClick={isListening ? stopListening : startListening}
            disabled={isLoading}
            title={isListening ? t('ai.micStop') : t('ai.micTooltip')}
            className={`p-2.5 rounded-xl transition-all shadow-sm flex items-center justify-center cursor-pointer ${
              isListening
                ? 'bg-rose-600 text-white animate-pulse ring-2 ring-rose-400'
                : 'bg-slate-100 text-slate-700 hover:bg-sky-50 hover:text-sky-600 border border-slate-200'
            }`}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          {/* Submit Prompt Button */}
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className="p-2.5 bg-sky-600 text-white rounded-xl hover:bg-sky-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm flex items-center justify-center cursor-pointer"
          >
            {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </div>
      </form>
    </div>
  );
};
export default AIChatDrawer;
