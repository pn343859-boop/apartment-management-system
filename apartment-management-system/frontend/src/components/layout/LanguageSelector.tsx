import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { SUPPORTED_LANGUAGES, LanguageOption } from '../../i18n';
import { Globe, Check, ChevronDown } from 'lucide-react';

interface LanguageSelectorProps {
  variant?: 'header' | 'modal' | 'compact';
  className?: string;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  variant = 'header',
  className = '',
}) => {
  const { i18n, t } = useTranslation();
  const { language, changeLanguage } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const activeLangCode = language || i18n.language || 'en';
  const currentLang =
    SUPPORTED_LANGUAGES.find((l) => l.code === activeLangCode) || SUPPORTED_LANGUAGES[0];

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleSelectLanguage = (lang: LanguageOption) => {
    changeLanguage(lang.code);
    setIsOpen(false);
  };

  if (variant === 'modal') {
    return (
      <div className={`space-y-3 ${className}`}>
        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
          {t('profile.preferredLanguage')}
        </label>
        <p className="text-xs text-slate-500">{t('profile.languageHelp')}</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const isSelected = lang.code === activeLangCode;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => handleSelectLanguage(lang)}
                className={`flex items-center justify-between p-3 rounded-xl border text-left transition-all ${
                  isSelected
                    ? 'border-sky-500 bg-sky-50 text-sky-900 ring-2 ring-sky-500/20 font-bold shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div>
                  <div className="text-xs font-semibold">{lang.name}</div>
                  <div className="text-sm font-bold text-sky-700 mt-0.5">{lang.nativeName}</div>
                </div>
                {isSelected && <Check className="w-4 h-4 text-sky-600 flex-shrink-0 ml-1.5" />}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative inline-block text-left ${className}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="true"
        aria-expanded={isOpen}
        title={t('common.selectLanguage')}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition-all cursor-pointer ${
          variant === 'compact'
            ? 'bg-white/90 backdrop-blur-xs border-slate-200 text-slate-700 hover:bg-slate-50 shadow-xs'
            : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700 hover:text-sky-700 shadow-2xs'
        }`}
      >
        <Globe className="w-3.5 h-3.5 text-sky-600 flex-shrink-0" />
        <span className="font-bold text-sky-800">{currentLang.nativeName}</span>
        <ChevronDown className="w-3 h-3 text-slate-400 ml-0.5" />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-2xl border border-slate-200 py-2 z-50 animate-in fade-in zoom-in-95 duration-150">
          <div className="px-3 py-1.5 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            {t('common.selectLanguage')}
          </div>
          <div className="max-h-72 overflow-y-auto py-1 scrollbar-thin">
            {SUPPORTED_LANGUAGES.map((lang) => {
              const isSelected = lang.code === activeLangCode;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => handleSelectLanguage(lang)}
                  className={`w-full flex items-center justify-between px-3.5 py-2 text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-sky-50 text-sky-700 font-bold'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500 text-[11px] font-medium w-16">{lang.name}</span>
                    <span className="font-bold text-sky-950 text-sm">{lang.nativeName}</span>
                  </div>
                  {isSelected && <Check className="w-4 h-4 text-sky-600 flex-shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
export default LanguageSelector;
