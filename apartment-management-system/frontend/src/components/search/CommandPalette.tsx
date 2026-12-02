import React, { useState, useEffect, useRef } from 'react';
import apiClient from '../../services/api.client';
import { 
  Search, 
  Home, 
  User, 
  AlertCircle, 
  Megaphone, 
  CalendarCheck, 
  CreditCard, 
  UserCheck, 
  Package, 
  X, 
  Loader2, 
  CornerDownLeft,
  Command
} from 'lucide-react';

export interface SearchItem {
  id: string;
  category: 'FLAT' | 'PERSON' | 'COMPLAINT' | 'NOTICE' | 'FACILITY' | 'BILLING' | 'VISITOR' | 'DELIVERY';
  title: string;
  subtitle: string;
  tab: string;
  metadata?: any;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectResult: (tab: string, item: SearchItem) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  onSelectResult,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Global Ctrl+K / Cmd+K trigger
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isOpen) {
          onClose();
        } else {
          // Open handled by parent or layout state
        }
      } else if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setQuery('');
      setResults([]);
      setSelectedIndex(0);
    }
  }, [isOpen]);

  // Debounced search query
  useEffect(() => {
    if (!query.trim() || query.trim().length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await apiClient.get(`/search?q=${encodeURIComponent(query.trim())}`);
        if (res.data?.success) {
          setResults(res.data.data.results || []);
          setSelectedIndex(0);
        }
      } catch (err) {
        console.error('Search error', err);
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [query]);

  // Keyboard navigation within results
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        results.length > 0 ? (prev - 1 + results.length) % results.length : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (results[selectedIndex]) {
        onSelectResult(results[selectedIndex].tab, results[selectedIndex]);
        onClose();
      }
    }
  };

  if (!isOpen) return null;

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'FLAT':
        return <Home className="w-4 h-4 text-sky-500" />;
      case 'PERSON':
        return <User className="w-4 h-4 text-emerald-500" />;
      case 'COMPLAINT':
        return <AlertCircle className="w-4 h-4 text-amber-500" />;
      case 'NOTICE':
        return <Megaphone className="w-4 h-4 text-purple-500" />;
      case 'FACILITY':
        return <CalendarCheck className="w-4 h-4 text-teal-500" />;
      case 'BILLING':
        return <CreditCard className="w-4 h-4 text-rose-500" />;
      case 'VISITOR':
        return <UserCheck className="w-4 h-4 text-emerald-600" />;
      case 'DELIVERY':
        return <Package className="w-4 h-4 text-sky-600" />;
      default:
        return <Search className="w-4 h-4 text-slate-400" />;
    }
  };

  const getCategoryBadge = (category: string) => {
    switch (category) {
      case 'FLAT':
        return 'bg-sky-50 text-sky-700 border-sky-200';
      case 'PERSON':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'COMPLAINT':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'NOTICE':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'FACILITY':
        return 'bg-teal-50 text-teal-700 border-teal-200';
      case 'BILLING':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'VISITOR':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'DELIVERY':
        return 'bg-sky-50 text-sky-700 border-sky-200';
      default:
        return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
      <div
        className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[580px] animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Bar Input */}
        <div className="flex items-center px-4 py-3.5 border-b border-slate-200">
          <Search className="w-5 h-5 text-slate-400 mr-3 flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search flats, residents, staff, tickets, notices, amenities..."
            className="flex-1 bg-transparent text-slate-900 placeholder-slate-400 text-sm focus:outline-none"
          />
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin text-slate-400 mr-2" />
          ) : query ? (
            <button
              onClick={() => setQuery('')}
              className="text-slate-400 hover:text-slate-600 mr-2"
            >
              <X className="w-4 h-4" />
            </button>
          ) : null}
          <div className="flex items-center space-x-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] text-slate-500 font-mono">
            <span>ESC</span>
          </div>
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto p-2">
          {query.trim().length < 2 ? (
            <div className="py-12 px-6 text-center">
              <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400 mb-3">
                <Command className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium text-slate-700">Quick Command Palette</p>
              <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">
                Type at least 2 characters to search across apartments, residents, staff, complaints, notices, and amenities.
              </p>
            </div>
          ) : loading && results.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
              <p className="text-xs">Searching society records...</p>
            </div>
          ) : results.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <p className="text-sm font-semibold text-slate-700">No matching records found</p>
              <p className="text-xs text-slate-400 mt-1">
                We couldn't find any results matching &quot;{query}&quot;
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Matching Results ({results.length})
              </div>
              {results.map((item, idx) => {
                const isSelected = idx === selectedIndex;
                return (
                  <div
                    key={`${item.category}-${item.id}-${idx}`}
                    onClick={() => {
                      onSelectResult(item.tab, item);
                      onClose();
                    }}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-sky-500 text-white'
                        : 'hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                          isSelected ? 'bg-white/20 text-white' : 'bg-slate-100'
                        }`}
                      >
                        {getCategoryIcon(item.category)}
                      </div>
                      <div className="min-w-0">
                        <div
                          className={`text-xs font-semibold truncate ${
                            isSelected ? 'text-white' : 'text-slate-900'
                          }`}
                        >
                          {item.title}
                        </div>
                        <div
                          className={`text-[11px] truncate ${
                            isSelected ? 'text-sky-100' : 'text-slate-500'
                          }`}
                        >
                          {item.subtitle}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 flex-shrink-0 ml-3">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-semibold rounded-md border ${
                          isSelected
                            ? 'bg-white/20 text-white border-white/30'
                            : getCategoryBadge(item.category)
                        }`}
                      >
                        {item.category}
                      </span>
                      {isSelected && (
                        <CornerDownLeft className="w-3.5 h-3.5 text-white/80" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Shortcut Tips */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <div className="flex items-center space-x-3">
            <span className="flex items-center space-x-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono shadow-xs">
                ↑
              </kbd>
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono shadow-xs">
                ↓
              </kbd>
              <span className="ml-1">to navigate</span>
            </span>
            <span className="flex items-center space-x-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono shadow-xs">
                ↵
              </kbd>
              <span className="ml-1">to select</span>
            </span>
          </div>
          <div className="flex items-center space-x-1">
            <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono shadow-xs">
              ESC
            </kbd>
            <span className="ml-1">to close</span>
          </div>
        </div>
      </div>
    </div>
  );
};
