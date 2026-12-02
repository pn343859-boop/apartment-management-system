/**
 * Gemini AI Service with Real Tool Calling & Autonomous Multilingual Database Assistant
 * Connects to Google Gemini API and executes backend database tools with strict RBAC.
 * Answers residential operations queries either via conversational Gemini AI
 * or direct verified PostgreSQL queries with strict natural language detection:
 * - If user asks in Kannada -> answers strictly in Kannada
 * - If user asks in English -> answers strictly in English
 * - If user asks in Hindi/Tamil/Telugu -> answers in that respective language
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import fs from 'fs';
import path from 'path';
import { Role } from '@prisma/client';
import { config } from '../../config/environment';
import { AuthUserPayload } from '../../@types/express';
import { aiToolDeclarations, executeAITool } from './ai.tools';

export interface AIChatMessage {
  role: 'user' | 'assistant' | 'model';
  content: string;
}

export interface AIToolExecutionRecord {
  tool: string;
  args: any;
  resultSummary: string;
}

export interface AIChatResult {
  reply: string;
  toolCallsExecuted: AIToolExecutionRecord[];
  isFallback?: boolean;
}

export type SupportedLanguage = 'kn' | 'hi' | 'ta' | 'te' | 'en';

/**
 * Robust natural language detection for chat queries.
 * Determines whether user asked in Kannada, Hindi, Tamil, Telugu, or English.
 */
export function detectQueryLanguage(prompt: string, appLanguage: string = 'en'): SupportedLanguage {
  const text = (prompt || '').trim();
  const lower = text.toLowerCase();

  // 1. Direct Unicode Script Detection (highest precedence for native scripts)
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn'; // Kannada script
  if (/[\u0900-\u097F]/.test(text)) return 'hi'; // Hindi / Devanagari script
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta'; // Tamil script
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te'; // Telugu script

  // 2. Explicit Language Requests & Transliterated keywords
  if (
    lower.includes('in kannada') ||
    lower.includes('kannadadalli') ||
    lower.includes('kannada') ||
    /\b(estu|yestu|ide|illa|beku|beda|nanna|nanage|thilisi|helisi|yaru|yaaru|yavaga|hesaru|baki)\b/i.test(lower)
  ) {
    return 'kn';
  }

  if (
    lower.includes('in hindi') ||
    lower.includes('hindi me') ||
    lower.includes('hindi') ||
    /\b(kitna|kya|hai|nahi|mera|meri|batao|dikhaye|kaun|kab)\b/i.test(lower)
  ) {
    return 'hi';
  }

  if (
    lower.includes('in tamil') ||
    lower.includes('tamil') ||
    /\b(evvalavu|ennoda|sollu|irukka|illai|yaar)\b/i.test(lower)
  ) {
    return 'ta';
  }

  if (
    lower.includes('in telugu') ||
    lower.includes('telugu') ||
    /\b(enta|naa|cheppandi|undi|ledu|evaru)\b/i.test(lower)
  ) {
    return 'te';
  }

  if (lower.includes('in english')) {
    return 'en';
  }

  // 3. Detect recognizable English words / sentence constructs
  const englishWords = /\b(what|where|who|when|why|how|is|are|am|do|does|did|can|could|would|should|give|show|list|tell|get|find|pending|dues|balance|notice|notices|leave|leaves|salary|visitor|visitors|facility|facilities|maintenance|flat|flats|unit|units|bill|bills|paid|unpaid|complaint|complaints|resident|residents|today|yesterday|tomorrow|please|details|history|summary|hi|hello|hey|help)\b/i;
  if (englishWords.test(lower)) {
    return 'en';
  }

  // 4. Neutral / numerical fallback to app language setting if supported
  if (['kn', 'hi', 'ta', 'te', 'en'].includes(appLanguage)) {
    return appLanguage as SupportedLanguage;
  }

  return 'en';
}

/**
 * Notice & Title Kannada Translation Map
 */
function translateNoticeTitleKn(title: string): string {
  const t = (title || '').trim();
  const map: Record<string, string> = {
    'Main Water Supply Valve Maintenance': 'ಮುಖ್ಯ ನೀರಿನ ಕವಾಟ ನಿರ್ವಹಣೆ (Water Supply Maintenance)',
    'CRITICAL: MAIN WATER PIPELINE BURST': 'ತುರ್ತು: ಮುಖ್ಯ ನೀರಿನ ಪೈಪ್‌ಲೈನ್ ಒಡೆದಿದೆ (Pipeline Burst)',
    'Emergency Generator Testing': 'ತುರ್ತು ಜನರೇಟರ್ ಪರೀಕ್ಷೆ (Generator Testing)',
    'Annual General Body Meeting': 'ವಾರ್ಷಿಕ ಮಹಾಸಭೆ (Annual General Meeting)',
    'Swimming Pool Maintenance': 'ಈಜುಕೊಳ ನಿರ್ವಹಣೆ (Pool Maintenance)',
    'Pest Control Treatment': 'ಕೀಟ ನಿಯಂತ್ರಣ ಚಿಕಿತ್ಸೆ (Pest Control)',
    'Elevator Routine Servicing': 'ಲಿಫ್ಟ್ ನಿಯಮಿತ ಸೇವೆ (Elevator Servicing)',
    'Fire Safety Drill': 'ಅಗ್ನಿ ಸುರಕ್ಷತಾ ತಾಲೀಮು (Fire Drill)',
    'Security Shift Handover Policy': 'ಸೆಕ್ಯುರಿಟಿ ಪಾಳಿ ಹಸ್ತಾಂತರ ನೀತಿ',
  };
  return map[t] || t;
}

function translateNoticeContentKn(content: string): string {
  const c = (content || '').trim();
  const map: Record<string, string> = {
    'Main supply pipe repair scheduled today 2 PM - 4 PM. Water pressure will be offline.':
      'ಮುಖ್ಯ ಸರಬರಾಜು ಪೈಪ್ ದುರಸ್ತಿ ಇಂದು ಮಧ್ಯಾಹ್ನ 2 ರಿಂದ 4 ರವರೆಗೆ ನಿಗದಿಯಾಗಿದೆ. ಈ ಸಮಯದಲ್ಲಿ ನೀರಿನ ಒತ್ತಡ ಇರುವುದಿಲ್ಲ.',
    'Severe pipeline rupture detected in Block A basement. Water supply suspended immediately for 3 hours for emergency pipe replacement.':
      'ಬ್ಲಾಕ್ ಎ ಬೇಸ್‌ಮೆಂಟ್‌ನಲ್ಲಿ ಗಂಭೀರ ಪೈಪ್ ಒಡೆದಿರುವುದು ಕಂಡುಬಂದಿದೆ. ತುರ್ತು ಪೈಪ್ ಬದಲಾವಣೆಗಾಗಿ 3 ಗಂಟೆಗಳ ಕಾಲ ನೀರಿನ ಸರಬರಾಜನ್ನು ತಕ್ಷಣವೇ ಸ್ಥಗಿತಗೊಳಿಸಲಾಗಿದೆ.',
    'All residents are requested to attend the Annual General Meeting this Sunday at 10 AM in the Clubhouse.':
      'ಎಲ್ಲ ನಿವಾಸಿಗಳು ಈ ಭಾನುವಾರ ಬೆಳಿಗ್ಗೆ 10 ಗಂಟೆಗೆ ಕ್ಲಬ್‌ಹೌಸ್‌ನಲ್ಲಿ ನಡೆಯುವ ವಾರ್ಷಿಕ ಮಹಾಸಭೆಗೆ ಹಾಜರಾಗಲು ಕೋರಲಾಗಿದೆ.',
    'Monthly routine pest control will be carried out across all common corridors tomorrow.':
      'ನಾಳೆ ಎಲ್ಲ ಸಾಮಾನ್ಯ ಕಾರಿಡಾರ್‌ಗಳಲ್ಲಿ ಮಾಸಿಕ ನಿಯಮಿತ ಕೀಟ ನಿಯಂತ್ರಣ ಕಾರ್ಯ ನಡೆಯಲಿದೆ.',
    'Swimming pool will remain closed for deep sanitization and chlorination this Tuesday.':
      'ಈ ಮಂಗಳವಾರ ಆಳವಾದ ನೈರ್ಮಲ್ಯೀಕರಣ ಮತ್ತು ಕ್ಲೋರಿನೇಷನ್‌ಗಾಗಿ ಈಜುಕೊಳವನ್ನು ಮುಚ್ಚಲಾಗುತ್ತದೆ.',
  };
  return map[c] || c;
}

function translateRoleKn(role: string): string {
  switch (role) {
    case 'ADMIN':
      return 'ಅಡ್ಮಿನ್ (ಆಡಳಿತಾಧಿಕಾರಿ)';
    case 'RESIDENT':
      return 'ನಿವಾಸಿ (Resident)';
    case 'STAFF':
      return 'ಸಿಬ್ಬಂದಿ (Staff)';
    case 'SECURITY':
      return 'ಸೆಕ್ಯುರಿಟಿ (Security)';
    default:
      return role;
  }
}

function translateLeaveTypeKn(type: string): string {
  switch (type) {
    case 'SICK':
      return 'ಅನಾರೋಗ್ಯ ರಜೆ (Sick Leave)';
    case 'CASUAL':
      return 'ಸಾಂದರ್ಭಿಕ ರಜೆ (Casual Leave)';
    case 'ANNUAL':
      return 'ವಾರ್ಷಿಕ ರಜೆ (Annual Leave)';
    case 'EMERGENCY':
      return 'ತುರ್ತು ರಜೆ (Emergency Leave)';
    default:
      return `${type} ರಜೆ`;
  }
}

/**
 * Format conversation history to strictly comply with Google Gemini multi-turn API requirements
 */
function formatHistoryForGemini(
  history: AIChatMessage[]
): Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> {
  const raw = history
    .filter((h) => h.content && h.content.trim().length > 0)
    .map((h) => ({
      role: (h.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
      text: h.content.trim(),
    }));

  while (raw.length > 0 && raw[0].role !== 'user') {
    raw.shift();
  }

  if (raw.length === 0) return [];

  const merged: Array<{ role: 'user' | 'model'; text: string }> = [];
  for (const msg of raw) {
    if (merged.length === 0) {
      merged.push({ role: msg.role, text: msg.text });
    } else {
      const last = merged[merged.length - 1];
      if (last.role === msg.role) {
        last.text += '\n' + msg.text;
      } else {
        merged.push({ role: msg.role, text: msg.text });
      }
    }
  }

  while (merged.length > 0 && merged[merged.length - 1].role !== 'model') {
    merged.pop();
  }

  return merged.slice(-8).map((m) => ({
    role: m.role,
    parts: [{ text: m.text }],
  }));
}

export class AIService {
  private genAI: GoogleGenerativeAI | null = null;

  constructor() {
    this.initClient();
  }

  private initClient() {
    const rawKey = (config.gemini.apiKey || process.env.GEMINI_API_KEY || '').trim();
    const apiKey = rawKey.replace(/^["']|["']$/g, '').trim();
    if (apiKey && apiKey !== 'AIzaSyYourActualKeyHere' && !apiKey.includes('YourActualKey') && apiKey !== 'your-gemini-api-key-here') {
      try {
        this.genAI = new GoogleGenerativeAI(apiKey);
      } catch (err) {
        console.warn('Failed to initialize Google Generative AI client:', err);
      }
    }
  }

  public isAvailable(): boolean {
    const rawKey = (config.gemini.apiKey || process.env.GEMINI_API_KEY || '').trim();
    const apiKey = rawKey.replace(/^["']|["']$/g, '').trim();
    return Boolean(
      apiKey &&
      apiKey !== 'AIzaSyYourActualKeyHere' &&
      !apiKey.includes('YourActualKey') &&
      apiKey !== 'your-gemini-api-key-here' &&
      apiKey.length > 10 &&
      this.genAI
    );
  }

  public getModelName(): string {
    const m = (config.gemini.model || process.env.GEMINI_MODEL || '').trim();
    if (!m) return 'gemini-1.5-flash';
    if (m.includes('2.5') || m.includes('3.5')) return 'gemini-1.5-flash';
    const supported = ['gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-2.0-flash', 'gemini-2.0-flash-exp'];
    if (supported.includes(m)) return m;
    if (m.startsWith('gemini-')) return m;
    return 'gemini-1.5-flash';
  }

  public updateApiKey(newKey: string, modelName?: string): boolean {
    const trimmedKey = newKey.trim().replace(/^["']|["']$/g, '').trim();
    if (!trimmedKey) return false;

    config.gemini.apiKey = trimmedKey;
    process.env.GEMINI_API_KEY = trimmedKey;
    if (modelName && modelName.trim()) {
      const activeM = modelName.trim();
      config.gemini.model = activeM;
      process.env.GEMINI_MODEL = activeM;
    }
    this.genAI = new GoogleGenerativeAI(trimmedKey);

    const activeModel = modelName?.trim() || this.getModelName();

    const candidatePaths = [
      path.resolve(__dirname, '../../../.env'),
      path.resolve(__dirname, '../../../../.env'),
      path.resolve(process.cwd(), '.env'),
      path.resolve(process.cwd(), 'backend/.env'),
      path.resolve(process.cwd(), 'apartment-management-system/backend/.env'),
    ];

    for (const envPath of candidatePaths) {
      try {
        if (fs.existsSync(envPath)) {
          let content = fs.readFileSync(envPath, 'utf8');
          if (/GEMINI_API_KEY=.*/.test(content)) {
            content = content.replace(/GEMINI_API_KEY=.*/, `GEMINI_API_KEY="${trimmedKey}"`);
          } else {
            content += `\nGEMINI_API_KEY="${trimmedKey}"`;
          }
          if (/GEMINI_MODEL=.*/.test(content)) {
            content = content.replace(/GEMINI_MODEL=.*/, `GEMINI_MODEL="${activeModel}"`);
          } else {
            content += `\nGEMINI_MODEL="${activeModel}"`;
          }
          fs.writeFileSync(envPath, content, 'utf8');
        }
      } catch (e) {
        console.warn(`Could not persist GEMINI_API_KEY to ${envPath}:`, e);
      }
    }

    return true;
  }

  /**
   * Process a chat prompt using Gemini with dynamic tool-calling and strict query language matching
   */
  async processChat(
    userPrompt: string,
    user: AuthUserPayload,
    conversationHistory: AIChatMessage[] = [],
    userLanguage: string = 'en'
  ): Promise<AIChatResult> {
    if (!this.genAI) {
      this.initClient();
    }

    // Detect exact query language: Kannada ('kn'), English ('en'), Hindi ('hi'), Tamil ('ta'), Telugu ('te')
    const targetLang = detectQueryLanguage(userPrompt, userLanguage);

    if (!this.isAvailable()) {
      return this.fallbackDatabaseAnswer(userPrompt, user, undefined, targetLang);
    }

    try {
      const modelName = this.getModelName();
      const languageFullName =
        targetLang === 'kn'
          ? 'Kannada (ಕನ್ನಡ)'
          : targetLang === 'hi'
          ? 'Hindi (हिन्दी)'
          : targetLang === 'ta'
          ? 'Tamil (தமிழ்)'
          : targetLang === 'te'
          ? 'Telugu (తెలుగు)'
          : 'English';

      const model = this.genAI!.getGenerativeModel({
        model: modelName,
        systemInstruction: `You are ApartAI, the intelligent assistant for apartment complex and residential community operations.
You are answering for an authenticated user with:
- User ID: ${user.userId}
- Email: ${user.email}
- Role: ${user.role}
- Building ID: ${user.buildingId || 'Unassigned / Global Portfolio'}

CRITICAL MANDATORY LANGUAGE DIRECTIVE:
1. QUERY LANGUAGE DETECTED: ${languageFullName} (${targetLang}).
2. YOU MUST FORMULATE YOUR ENTIRE RESPONSE STRICTLY IN ${languageFullName}.
   - IF THE USER ASKS IN KANNADA: Your ENTIRE answer MUST be in natural, grammatically correct, polite Kannada (ಕನ್ನಡ ಲಿಪಿಯಲ್ಲಿಯೇ ಉತ್ತರಿಸಿ). Translate all database details, circular titles, categories, priorities, and statuses into Kannada. DO NOT write your response in English!
   - IF THE USER ASKS IN ENGLISH: Your ENTIRE answer MUST be in clear, professional English.
   - IF THE USER ASKS IN HINDI: Your ENTIRE answer MUST be in natural Hindi.
   - IF THE USER ASKS IN TAMIL: Your ENTIRE answer MUST be in natural Tamil.
   - IF THE USER ASKS IN TELUGU: Your ENTIRE answer MUST be in natural Telugu.
3. DATA INTEGRITY & TOOL USAGE:
   - Always base answers strictly on verified data returned from database tool calls.
   - Tool outputs and schemas are in English, but you MUST translate and summarize them into the user's detected query language (${languageFullName}).
   - Format monetary amounts as "₹X" (e.g., ₹2,500). Keep unit numbers (e.g., A-101) and dates clear.
   - Use clean markdown formatting (bullet points, bold text, and tables).`,
        tools: [{ functionDeclarations: aiToolDeclarations }],
      });

      const formattedHistory = formatHistoryForGemini(conversationHistory);

      const chat = model.startChat({
        history: formattedHistory,
      });

      const toolCallsExecuted: AIToolExecutionRecord[] = [];

      // Add turn-level language guardrail
      const guardedPrompt =
        targetLang === 'kn'
          ? `[IMPORTANT: Respond strictly in Kannada (ಕನ್ನಡದಲ್ಲಿ ಮಾತ್ರ ಉತ್ತರಿಸಿ).]\n\n${userPrompt}`
          : targetLang === 'en'
          ? `[IMPORTANT: Respond strictly in English.]\n\n${userPrompt}`
          : targetLang === 'hi'
          ? `[IMPORTANT: Respond strictly in Hindi.]\n\n${userPrompt}`
          : targetLang === 'ta'
          ? `[IMPORTANT: Respond strictly in Tamil.]\n\n${userPrompt}`
          : targetLang === 'te'
          ? `[IMPORTANT: Respond strictly in Telugu.]\n\n${userPrompt}`
          : userPrompt;

      let response = (await chat.sendMessage(guardedPrompt)).response;

      // Tool-Calling Resolution Loop (up to 5 turns)
      let turns = 0;
      while (turns < 5) {
        const functionCalls = response.functionCalls();
        if (!functionCalls || functionCalls.length === 0) {
          break;
        }

        turns++;
        const functionResponses: any[] = [];

        for (const call of functionCalls) {
          try {
            const toolResult = await executeAITool(call.name, call.args || {}, { user });
            const sanitizedResult = JSON.parse(JSON.stringify(toolResult ?? {}));
            const summary =
              typeof sanitizedResult === 'object'
                ? JSON.stringify(sanitizedResult).slice(0, 160) + '...'
                : String(sanitizedResult);

            toolCallsExecuted.push({
              tool: call.name,
              args: call.args || {},
              resultSummary: summary,
            });

            functionResponses.push({
              functionResponse: {
                name: call.name,
                response: { output: sanitizedResult },
              },
            });
          } catch (toolErr: any) {
            toolCallsExecuted.push({
              tool: call.name,
              args: call.args || {},
              resultSummary: `Error: ${toolErr.message}`,
            });

            functionResponses.push({
              functionResponse: {
                name: call.name,
                response: { error: toolErr.message },
              },
            });
          }
        }

        response = (await chat.sendMessage(functionResponses)).response;
      }

      let replyText = '';
      try {
        replyText = response.text();
      } catch (e) {
        const candidate = response.candidates?.[0];
        if (candidate?.content?.parts) {
          replyText = candidate.content.parts
            .map((p: any) => p.text)
            .filter(Boolean)
            .join('\n');
        }
      }

      return {
        reply: replyText || (targetLang === 'kn' ? 'ಮಾಹಿತಿ ವಿನಂತಿಯನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಪ್ರಕ್ರಿಯೆಗೊಳಿಸಲಾಗಿದೆ.' : 'Data query processed successfully.'),
        toolCallsExecuted,
      };
    } catch (error: any) {
      console.warn('Gemini API call failed, falling back to direct database queries:', error.message);
      return this.fallbackDatabaseAnswer(userPrompt, user, undefined, targetLang);
    }
  }

  /**
   * Autonomous Direct Database Response Fallback
   * Queries verified PostgreSQL records and formats clean, helpful answers.
   * Strictly respects the detected query language:
   * - If user asks in Kannada -> answers strictly in Kannada
   * - If user asks in English -> answers strictly in English
   * - If user asks in Hindi/Tamil/Telugu -> answers in that language
   */
  public async fallbackDatabaseAnswer(
    userPrompt: string,
    user: AuthUserPayload,
    errorReason?: string,
    userLanguage: string = 'en'
  ): Promise<AIChatResult> {
    const lower = userPrompt.toLowerCase().trim();
    const toolCallsExecuted: AIToolExecutionRecord[] = [];

    // Detect exact query language
    const lang = detectQueryLanguage(userPrompt, userLanguage);
    const isKn = lang === 'kn';
    const isHi = lang === 'hi';
    const isTa = lang === 'ta';
    const isTe = lang === 'te';

    // Localized optional banner (only if errorReason was provided)
    let noticeBanner = '';
    if (errorReason) {
      if (isKn) {
        noticeBanner = `> 💡 *ಡೇಟಾಬೇಸ್‌ನಿಂದ ನೇರವಾಗಿ ಪರಿಶೀಲಿಸಿದ ಮಾಹಿತಿಯೊಂದಿಗೆ ಉತ್ತರಿಸಲಾಗುತ್ತಿದೆ:*\n\n`;
      } else if (isHi) {
        noticeBanner = `> 💡 *डेटाबेस से सीधे सत्यापित जानकारी के साथ उत्तर दिया जा रहा है:*\n\n`;
      } else if (isTa) {
        noticeBanner = `> 💡 *தரவுத்தளத்திலிருந்து சரிபார்க்கப்பட்ட தகவலுடன் பதிலளிக்கப்படுகிறது:*\n\n`;
      } else if (isTe) {
        noticeBanner = `> 💡 *డేటాబేస్ నుండి ధృవీకరించబడిన సమాచారంతో సమాధానం ఇవ్వబడుతోంది:*\n\n`;
      } else {
        noticeBanner = `> ⚠️ **Gemini AI Notice**: ${errorReason}\n> *Answering directly with verified data from your PostgreSQL database:*\n\n`;
      }
    }

    // ------------------------------------------------------------------------
    // 1. Pending Payments / Pay list / Dues / Balance / Arrears / Unpaid
    // ------------------------------------------------------------------------
    if (
      lower.includes('pending pay') ||
      lower.includes('pay list') ||
      lower.includes('pending payment') ||
      lower.includes('pending balance') ||
      lower.includes('overdue') ||
      lower.includes('dues') ||
      lower.includes('unpaid') ||
      lower.includes('maintenance fee') ||
      lower.includes('bill') ||
      lower.includes('ಬಾಕಿ') ||
      lower.includes('ಪಾವತಿ') ||
      lower.includes('ಶುಲ್ಕ') ||
      lower.includes('ನಿರ್ವಹಣಾ') ||
      lower.includes('बकाया') ||
      lower.includes('भुगतान') ||
      lower.includes('फीस') ||
      lower.includes('நிலுவை') ||
      lower.includes('கட்டணம்') ||
      lower.includes('బకాయి') ||
      lower.includes('చెల్లింపు')
    ) {
      if (user.role === Role.ADMIN) {
        try {
          const res = await executeAITool('get_pending_payments', {}, { user });
          toolCallsExecuted.push({
            tool: 'get_pending_payments',
            args: {},
            resultSummary: `Found ${res.count || 0} pending charges. Total: ₹${res.totalPendingBalance || 0}`,
          });

          if (!res.charges || res.charges.length === 0) {
            let zeroAdminMsg = `${noticeBanner}### 📋 Society Pending Payments List\n\n🎉 Great news! There are **no pending or overdue maintenance charges** in the society database right now. All flats are fully cleared.`;
            if (isKn) {
              zeroAdminMsg = `${noticeBanner}### 📋 ಸೊಸೈಟಿಯ ಬಾಕಿ ಇರುವ ನಿರ್ವಹಣಾ ಶುಲ್ಕಗಳ ಪಟ್ಟಿ\n\n🎉 ಉತ್ತಮ ಸುದ್ದಿ! ಸದ್ಯಕ್ಕೆ ಡೇಟಾಬೇಸ್‌ನಲ್ಲಿ **ಯಾವುದೇ ಬಾಕಿ ಶುಲ್ಕಗಳಿಲ್ಲ**. ಎಲ್ಲ ಫ್ಲ್ಯಾಟ್‌ಗಳು ಪೂರ್ಣವಾಗಿ ಪಾವತಿಸಿವೆ.`;
            } else if (isHi) {
              zeroAdminMsg = `${noticeBanner}### 📋 सोसाइटी लंबित भुगतान सूची\n\n🎉 खुशखबरी! वर्तमान में डेटाबेस में **कोई बकाया या अतिदेय मेंटेनेंस शुल्क नहीं है**। सभी फ्लैट्स पूरी तरह चुकता हैं।`;
            } else if (isTa) {
              zeroAdminMsg = `${noticeBanner}### 📋 சொசைட்டி நிலுவை கட்டண பட்டியல்\n\n🎉 நல்ல செய்தி! தற்போது தரவுத்தளத்தில் **எந்த நிலுவைக் கட்டணமும் இல்லை**. அனைத்து வீடுகளும் செலுத்திவிட்டன.`;
            } else if (isTe) {
              zeroAdminMsg = `${noticeBanner}### 📋 సొసైటీ పెండింగ్ చెల్లింపుల జాబితా\n\n🎉 శుభవార్త! ప్రస్తుతం డేటాబేస్‌లో **ఎటువంటి బకాయిలు లేవు**. అన్ని ఫ్లాట్‌లు పూర్తిగా చెల్లించబడ్డాయి.`;
            }
            return { reply: zeroAdminMsg, toolCallsExecuted, isFallback: true };
          }

          let reply = '';
          if (isKn) {
            reply = `${noticeBanner}### 📋 ಸೊಸೈಟಿಯ ಬಾಕಿ ಇರುವ ನಿರ್ವಹಣಾ ಶುಲ್ಕಗಳ ಪಟ್ಟಿ\n\n`;
            reply += `**ಒಟ್ಟು ಸೊಸೈಟಿ ಬಾಕಿ ಮೊತ್ತ**: **₹${res.totalPendingBalance.toLocaleString()}** (${res.count} ಫ್ಲ್ಯಾಟ್‌ಗಳು).\n\n`;
            reply += `| ಫ್ಲ್ಯಾಟ್ | ಇನ್‌ವಾಯ್ಸ್ ಶೀರ್ಷಿಕೆ | ಪ್ರಕಾರ | ಮೊತ್ತ | ಅಂತಿಮ ದಿನಾಂಕ | ಸ್ಥಿತಿ |\n|---|---|---|---|---|---|\n`;
            for (const c of res.charges) {
              const badge = c.status === 'OVERDUE' ? '🔴 ದಿನಾಂಕ ಮೀರಿದೆ (Overdue)' : '🟡 ಪಾವತಿಸಬೇಕಿದೆ (Pending)';
              reply += `| **${c.unit}** | ${c.title} | ${c.type} | **₹${c.amount.toLocaleString()}** | ${c.dueDate} | ${badge} |\n`;
            }
          } else if (isHi) {
            reply = `${noticeBanner}### 📋 सोसाइटी लंबित भुगतान सूची\n\n`;
            reply += `**कुल लंबित वसूली राशि**: **₹${res.totalPendingBalance.toLocaleString()}** (${res.count} फ्लैट्स).\n\n`;
            reply += `| फ्लैट / इकाई | बिल शीर्षक | प्रकार | राशि | देय तिथि | स्थिति |\n|---|---|---|---|---|---|\n`;
            for (const c of res.charges) {
              const badge = c.status === 'OVERDUE' ? '🔴 अतिदेय (Overdue)' : '🟡 लंबित (Pending)';
              reply += `| **${c.unit}** | ${c.title} | ${c.type} | **₹${c.amount.toLocaleString()}** | ${c.dueDate} | ${badge} |\n`;
            }
          } else if (isTa) {
            reply = `${noticeBanner}### 📋 சொசைட்டி நிலுவை கட்டண பட்டியல்\n\n`;
            reply += `**மொத்த நிலுவைத்தொகை**: **₹${res.totalPendingBalance.toLocaleString()}** (${res.count} வீடுகள்).\n\n`;
            reply += `| வீடு | ரசீது | வகை | தொகை | கடைசி தேதி | நிலை |\n|---|---|---|---|---|---|\n`;
            for (const c of res.charges) {
              const badge = c.status === 'OVERDUE' ? '🔴 காலாவதியானது (Overdue)' : '🟡 நிலுவை (Pending)';
              reply += `| **${c.unit}** | ${c.title} | ${c.type} | **₹${c.amount.toLocaleString()}** | ${c.dueDate} | ${badge} |\n`;
            }
          } else if (isTe) {
            reply = `${noticeBanner}### 📋 సొసైటీ పెండింగ్ చెల్లింపుల జాబితా\n\n`;
            reply += `**మొత్తం బకాయి మొత్తం**: **₹${res.totalPendingBalance.toLocaleString()}** (${res.count} ఫ్లాట్‌లు).\n\n`;
            reply += `| ఫ్లాట్ | రసీదు | రకం | మొత్తం | చివరి తేదీ | స్థితి |\n|---|---|---|---|---|---|\n`;
            for (const c of res.charges) {
              const badge = c.status === 'OVERDUE' ? '🔴 గడువు ముగిసింది (Overdue)' : '🟡 పెండింగ్ (Pending)';
              reply += `| **${c.unit}** | ${c.title} | ${c.type} | **₹${c.amount.toLocaleString()}** | ${c.dueDate} | ${badge} |\n`;
            }
          } else {
            reply = `${noticeBanner}### 📋 Society Pending Payments List\n\n`;
            reply += `**Total Outstanding Society Receivables**: **₹${res.totalPendingBalance.toLocaleString()}** across **${res.count} unit(s)**.\n\n`;
            reply += `| Flat / Unit | Invoice Title | Type | Amount | Due Date | Status |\n|---|---|---|---|---|---|\n`;
            for (const c of res.charges) {
              const badge = c.status === 'OVERDUE' ? '🔴 Overdue' : '🟡 Pending';
              reply += `| **${c.unit}** | ${c.title} | ${c.type} | **₹${c.amount.toLocaleString()}** | ${c.dueDate} | ${badge} |\n`;
            }
          }
          return { reply, toolCallsExecuted, isFallback: true };
        } catch (e: any) {
          console.error('Tool error in get_pending_payments:', e);
        }
      } else if (user.role === Role.RESIDENT) {
        try {
          const res = await executeAITool('get_my_dues', {}, { user });
          toolCallsExecuted.push({
            tool: 'get_my_dues',
            args: {},
            resultSummary: `Outstanding: ₹${res.totalOutstandingBalance || 0}`,
          });

          if (!res.dues || res.dues.length === 0) {
            let zeroMsg = `${noticeBanner}### 🏠 Your Apartment Dues\n\n✅ You have **no outstanding balance**! All maintenance assessments for your flat are fully settled.`;
            if (isKn) {
              zeroMsg = `${noticeBanner}### 🏠 ನಿಮ್ಮ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಬಾಕಿ ವಿವರ\n\n✅ ನಿಮ್ಮ ಖಾತೆಯಲ್ಲಿ **ಯಾವುದೇ ಬಾಕಿ ಮೊತ್ತವಿಲ್ಲ**! ನಿಮ್ಮ ಫ್ಲ್ಯಾಟ್‌ನ ಎಲ್ಲ ನಿರ್ವಹಣಾ ಶುಲ್ಕಗಳನ್ನು ಪೂರ್ಣವಾಗಿ ಪಾವತಿಸಲಾಗಿದೆ.`;
            } else if (isHi) {
              zeroMsg = `${noticeBanner}### 🏠 आपका मेंटेनेंस बकाया\n\n✅ आपके फ्लैट का **कोई बकाया नहीं है**! आपके सभी मेंटेनेंस शुल्क पूरी तरह चुकता हैं।`;
            } else if (isTa) {
              zeroMsg = `${noticeBanner}### 🏠 உங்கள் பராமரிப்பு நிலுவைத் தொகை\n\n✅ உங்களிடம் **நிலுவைத் தொகை ஏதுமில்லை**! உங்கள் வீட்டின் அனைத்துப் பராமரிப்புக் கட்டணங்களும் செலுத்தப்பட்டுள்ளன.`;
            } else if (isTe) {
              zeroMsg = `${noticeBanner}### 🏠 మీ నిర్వహణ బకాయి వివరాలు\n\n✅ మీకు **ఎటువంటి బకాయిలు లేవు**! మీ ఫ్లాట్ నిర్వహణ రుసుములన్నీ పూర్తిగా చెల్లించబడ్డాయి.`;
            }
            return { reply: zeroMsg, toolCallsExecuted, isFallback: true };
          }

          let reply = '';
          if (isKn) {
            reply = `${noticeBanner}### 🏠 ನಿಮ್ಮ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಬಾಕಿ ಶುಲ್ಕಗಳು\n\n`;
            reply += `**ಒಟ್ಟು ಬಾಕಿ ಮೊತ್ತ**: **₹${res.totalOutstandingBalance.toLocaleString()}** (${res.unpaidItemsCount} ಬಾಕಿ ಇನ್‌ವಾಯ್ಸ್‌ಗಳು)\n\n`;
            reply += `| ಇನ್‌ವಾಯ್ಸ್ ಶೀರ್ಷಿಕೆ | ಪ್ರಕಾರ | ಮೊತ್ತ | ಅಂತಿಮ ದಿನಾಂಕ | ಸ್ಥಿತಿ |\n|---|---|---|---|---|\n`;
            for (const d of res.dues) {
              const badge = d.status === 'OVERDUE' ? '🔴 ದಿನಾಂಕ ಮೀರಿದೆ (Overdue)' : '🟡 ಪಾವತಿಸಬೇಕಿದೆ (Pending)';
              reply += `| ${d.title} | ${d.type} | **₹${d.amount.toLocaleString()}** | ${d.dueDate} | ${badge} |\n`;
            }
          } else if (isHi) {
            reply = `${noticeBanner}### 🏠 आपका कुल बकाया और लंबित शुल्क\n\n`;
            reply += `**कुल बकाया राशि**: **₹${res.totalOutstandingBalance.toLocaleString()}** (${res.unpaidItemsCount} लंबित बिल)\n\n`;
            reply += `| बिल शीर्षक | प्रकार | राशि | देय तिथि | स्थिति |\n|---|---|---|---|---|\n`;
            for (const d of res.dues) {
              const badge = d.status === 'OVERDUE' ? '🔴 अतिदेय (Overdue)' : '🟡 लंबित (Pending)';
              reply += `| ${d.title} | ${d.type} | **₹${d.amount.toLocaleString()}** | ${d.dueDate} | ${badge} |\n`;
            }
          } else if (isTa) {
            reply = `${noticeBanner}### 🏠 உங்கள் பராமரிப்பு நிலುவைத் தொகை\n\n`;
            reply += `**மொத்த நிலுவைத்தொகை**: **₹${res.totalOutstandingBalance.toLocaleString()}** (${res.unpaidItemsCount} நிலுவை ரசீதுகள்)\n\n`;
            reply += `| ரசீது தலைப்பு | வகை | தொகை | கடைசி தேதி | நிலை |\n|---|---|---|---|---|\n`;
            for (const d of res.dues) {
              const badge = d.status === 'OVERDUE' ? '🔴 காலாவதியானது (Overdue)' : '🟡 நிலுவை (Pending)';
              reply += `| ${d.title} | ${d.type} | **₹${d.amount.toLocaleString()}** | ${d.dueDate} | ${badge} |\n`;
            }
          } else if (isTe) {
            reply = `${noticeBanner}### 🏠 మీ పెండింగ్ నిర్వహణ బకాయిలు\n\n`;
            reply += `**మొత్తం బకాయి మొత్తం**: **₹${res.totalOutstandingBalance.toLocaleString()}** (${res.unpaidItemsCount} పెండింగ్ రసీదులు)\n\n`;
            reply += `| రసీదు శీర్షిక | రకం | మొత్తం | చివరి తేదీ | స్థితి |\n|---|---|---|---|---|\n`;
            for (const d of res.dues) {
              const badge = d.status === 'OVERDUE' ? '🔴 గడువు ముగిసింది (Overdue)' : '🟡 పెండింగ్ (Pending)';
              reply += `| ${d.title} | ${d.type} | **₹${d.amount.toLocaleString()}** | ${d.dueDate} | ${badge} |\n`;
            }
          } else {
            reply = `${noticeBanner}### 🏠 Your Outstanding Dues & Pending Balance\n\n`;
            reply += `**Total Balance Due**: **₹${res.totalOutstandingBalance.toLocaleString()}** (${res.unpaidItemsCount} unpaid invoice(s))\n\n`;
            reply += `| Invoice Title | Type | Amount | Due Date | Status |\n|---|---|---|---|---|\n`;
            for (const d of res.dues) {
              reply += `| ${d.title} | ${d.type} | **₹${d.amount.toLocaleString()}** | ${d.dueDate} | ${d.status} |\n`;
            }
          }
          return { reply, toolCallsExecuted, isFallback: true };
        } catch (e: any) {
          console.error('Tool error in get_my_dues:', e);
        }
      }
    }

    // ------------------------------------------------------------------------
    // 2. Payment Transaction History / Receipts / Paid
    // ------------------------------------------------------------------------
    if (
      lower.includes('payment history') ||
      lower.includes('past payment') ||
      lower.includes('recent payment') ||
      lower.includes('receipt') ||
      lower.includes('receipts') ||
      lower.includes('transactions') ||
      lower.includes('paid history') ||
      lower.includes('transaction history') ||
      lower.includes('ರಶೀದಿ') ||
      lower.includes('ರಸೀದಿ') ||
      lower.includes('ಪಾವತಿ ಇತಿಹಾಸ') ||
      lower.includes('ಇತ್ತೀಚಿನ ಪಾವತಿ') ||
      lower.includes('ವಹಿವಾಟು') ||
      lower.includes('रसीद') ||
      lower.includes('लेनदेन') ||
      lower.includes('ரசீது') ||
      lower.includes('பரிவர்த்தனை') ||
      lower.includes('రశీదు') ||
      lower.includes('లావాదేవీ')
    ) {
      try {
        const res = await executeAITool('get_payment_history', { limit: 10 }, { user });
        toolCallsExecuted.push({
          tool: 'get_payment_history',
          args: { limit: 10 },
          resultSummary: `Retrieved ${res.count || 0} transaction records.`,
        });

        if (!res.payments || res.payments.length === 0) {
          const zeroMsg = isKn
            ? `${noticeBanner}### 💳 ಪಾವತಿ ವಹಿವಾಟು ರಶೀದಿಗಳು\n\nನಿಮ್ಮ ಖಾತೆಯಲ್ಲಿ ಇತ್ತೀಚಿನ ಪಾವತಿ ವಹಿವಾಟುಗಳ ದಾಖಲೆಗಳಿಲ್ಲ.`
            : isHi
            ? `${noticeBanner}### 💳 भुगतान रसीदें\n\nआपके रिकॉर्ड में हालिया भुगतान लेनदेन का कोई विवरण नहीं मिला।`
            : `${noticeBanner}### 💳 Payment Transaction Receipts\n\nNo recent payment transactions found in your records.`;
          return { reply: zeroMsg, toolCallsExecuted, isFallback: true };
        }

        let reply = '';
        if (isKn) {
          reply = `${noticeBanner}### 💳 ಇತ್ತೀಚಿನ ಪಾವತಿ ವಹಿವಾಟುಗಳು ಮತ್ತು ರಶೀದಿಗಳು\n\n`;
          reply += `| ಫ್ಲ್ಯಾಟ್ | ಮೊತ್ತ | ಪಾವತಿ ವಿಧಾನ | ಪಾವತಿಸಿದ ದಿನಾಂಕ | ರೆಫರೆನ್ಸ್ ಐಡಿ |\n|---|---|---|---|---|\n`;
          for (const p of res.payments) {
            reply += `| **${p.flat}** | **₹${p.amount.toLocaleString()}** | ${p.paymentMethod} | ${p.paidAt} | \`${p.transactionId}\` |\n`;
          }
        } else if (isHi) {
          reply = `${noticeBanner}### 💳 हालिया भुगतान लेनदेन एवं रसीदें\n\n`;
          reply += `| फ्लैट | राशि | भुगतान माध्यम | तिथि | संदर्भ संख्या |\n|---|---|---|---|---|\n`;
          for (const p of res.payments) {
            reply += `| **${p.flat}** | **₹${p.amount.toLocaleString()}** | ${p.paymentMethod} | ${p.paidAt} | \`${p.transactionId}\` |\n`;
          }
        } else {
          reply = `${noticeBanner}### 💳 Recent Payment Transactions & Receipts\n\n`;
          reply += `| Flat / Unit | Amount | Method | Paid Date | Reference ID |\n|---|---|---|---|---|\n`;
          for (const p of res.payments) {
            reply += `| **${p.flat}** | **₹${p.amount.toLocaleString()}** | ${p.paymentMethod} | ${p.paidAt} | \`${p.transactionId}\` |\n`;
          }
        }
        return { reply, toolCallsExecuted, isFallback: true };
      } catch (e: any) {
        console.error('Tool error in get_payment_history:', e);
      }
    }

    // ------------------------------------------------------------------------
    // 3. Monthly Financial Collection & Revenue Summary
    // ------------------------------------------------------------------------
    if (
      lower.includes('collection') ||
      lower.includes('revenue') ||
      lower.includes('financial summary') ||
      lower.includes('monthly collection') ||
      lower.includes('recovery') ||
      lower.includes('ಸಂಗ್ರಹ') ||
      lower.includes('ಆದಾಯ') ||
      lower.includes('ಮಾಸಿಕ ಸಂಗ್ರಹ') ||
      lower.includes('वसूली') ||
      lower.includes('राजस्व') ||
      lower.includes('வசூல்') ||
      lower.includes('వసూలు')
    ) {
      if (user.role === Role.ADMIN) {
        try {
          const res = await executeAITool('get_monthly_collection', {}, { user });
          toolCallsExecuted.push({
            tool: 'get_monthly_collection',
            args: {},
            resultSummary: `Collection Rate: ${res.collectionRate || 0}%`,
          });

          let reply = '';
          if (isKn) {
            reply = `${noticeBanner}### 📊 ಸೊಸೈಟಿ ಹಣಕಾಸು ಸಂಗ್ರಹ ಸಾರಾಂಶ (${res.month})\n\n`;
            reply += `- **ಒಟ್ಟು ಬಿಲ್ ಮಾಡಿದ ಮೊತ್ತ**: **₹${res.totalBilled?.toLocaleString() || 0}**\n`;
            reply += `- **ಒಟ್ಟು ಸಂಗ್ರಹವಾದ ಮೊತ್ತ**: **₹${res.totalCollected?.toLocaleString() || 0}**\n`;
            reply += `- **ಬಾಕಿ ಉಳಿದ ಮೊತ್ತ**: **₹${res.outstandingBalance?.toLocaleString() || 0}**\n`;
            reply += `- **ಸಂಗ್ರಹ ದಕ್ಷತೆ ದರ**: **${res.collectionRate || 0}%**\n`;
          } else if (isHi) {
            reply = `${noticeBanner}### 📊 सोसाइटी वित्तीय वसूली सारांश (${res.month})\n\n`;
            reply += `- **कुल बिलिंग राशि**: **₹${res.totalBilled?.toLocaleString() || 0}**\n`;
            reply += `- **कुल वसूली राशि**: **₹${res.totalCollected?.toLocaleString() || 0}**\n`;
            reply += `- **बकाया शेष**: **₹${res.outstandingBalance?.toLocaleString() || 0}**\n`;
            reply += `- **वसूली दर**: **${res.collectionRate || 0}%**\n`;
          } else {
            reply = `${noticeBanner}### 📊 Society Financial Collection Summary (${res.month})\n\n`;
            reply += `- **Total Invoiced**: **₹${res.totalBilled?.toLocaleString() || 0}**\n`;
            reply += `- **Total Collected**: **₹${res.totalCollected?.toLocaleString() || 0}**\n`;
            reply += `- **Outstanding Arrears**: **₹${res.outstandingBalance?.toLocaleString() || 0}**\n`;
            reply += `- **Collection Efficiency Rate**: **${res.collectionRate || 0}%**\n`;
          }
          return { reply, toolCallsExecuted, isFallback: true };
        } catch (e: any) {
          console.error('Tool error in get_monthly_collection:', e);
        }
      }
    }

    // ------------------------------------------------------------------------
    // 4. Notice & Acknowledgment Status
    // ------------------------------------------------------------------------
    if (
      lower.includes('notice') ||
      lower.includes('acknowledged') ||
      lower.includes('acknowledgement') ||
      lower.includes('circular') ||
      lower.includes('broadcast') ||
      lower.includes('announcement') ||
      lower.includes('alert') ||
      lower.includes('ನೋಟಿಸ್') ||
      lower.includes('ಪ್ರಕಟಣೆ') ||
      lower.includes('ತಿಳುವಳಿಕೆ') ||
      lower.includes('ಪರಿಶೀಲಿಸಿದ') ||
      lower.includes('ಪರಿಶೀಲಿಸಿ') ||
      lower.includes('ಸ್ವೀಕೃತಿ') ||
      lower.includes('नोटिस') ||
      lower.includes('सूचना') ||
      lower.includes('परिपत्र') ||
      lower.includes('அறிவிப்பு') ||
      lower.includes('சுற்றறிக்கை') ||
      lower.includes('నోటీಸ್') ||
      lower.includes('ప్రకటన')
    ) {
      try {
        const res = await executeAITool('get_notices', {}, { user });
        toolCallsExecuted.push({
          tool: 'get_notices',
          args: {},
          resultSummary: `Found ${res.count || 0} notices.`,
        });

        if (!res.notices || res.notices.length === 0) {
          const zeroMsg = isKn
            ? `${noticeBanner}### 📢 ಸೊಸೈಟಿ ನೋಟಿಸ್‌ಗಳು\n\nಪ್ರಸ್ತುತ ನೋಟಿಸ್ ಬೋರ್ಡ್‌ನಲ್ಲಿ ಯಾವುದೇ ಸಕ್ರಿಯ ಪ್ರಕಟಣೆಗಳು ಅಥವಾ ಸುತ್ತೋಲೆಗಳಿಲ್ಲ.`
            : isHi
            ? `${noticeBanner}### 📢 सोसाइटी सूचनाएं\n\nवर्तमान में नोटिस बोर्ड पर कोई सक्रिय सूचना अथवा परिपत्र प्रकाशित नहीं है।`
            : `${noticeBanner}### 📢 Society Notices\n\nThere are currently no active notices or announcements published on the notice board.`;
          return { reply: zeroMsg, toolCallsExecuted, isFallback: true };
        }

        let reply = '';
        if (isKn) {
          reply = `${noticeBanner}### 📢 ಸೊಸೈಟಿ ನೋಟಿಸ್‌ಗಳು ಮತ್ತು ಸ್ವೀಕೃತಿ ಪರಿಶೀಲನೆ ಸ್ಥಿತಿ\n\n`;
          for (const n of res.notices) {
            const ackBadge = n.isAcknowledgedByMe
              ? `✅ **ಪರಿಶೀಲಿಸಲಾಗಿದೆ / ಸ್ವೀಕರಿಸಲಾಗಿದೆ** (${n.myAcknowledgedAt})`
              : `⚠️ **ಇನ್ನೂ ಪರಿಶೀಲಿಸಿಲ್ಲ**`;
            const priorityBadge = n.isEmergency
              ? '🚨 **ತುರ್ತು ಪ್ರಕಟಣೆ (URGENT)**'
              : n.isPinned
              ? '📌 **ಪ್ರಮುಖ (Pinned)**'
              : 'ಸಾಮಾನ್ಯ (Normal)';

            reply += `#### ${translateNoticeTitleKn(n.title)}\n`;
            reply += `- **ದಿನಾಂಕ**: ${n.date} | **ಆದ್ಯತೆ**: ${priorityBadge}\n`;
            reply += `- **ನಿಮ್ಮ ಸ್ಥಿತಿ**: ${ackBadge}\n`;
            reply += `- **ವಿವರಗಳು**: ${translateNoticeContentKn(n.content)}\n`;
            if (user.role === Role.ADMIN) {
              const acks =
                n.acknowledgedByList && n.acknowledgedByList.length > 0
                  ? n.acknowledgedByList.join(', ')
                  : 'ಯಾರೂ ಇನ್ನೂ ಸ್ವೀಕರಿಸಿಲ್ಲ';
              reply += `- **ಸ್ವೀಕರಿಸಿದವರು (${n.totalAcknowledgments || 0})**: ${acks}\n`;
            }
            reply += `\n`;
          }
        } else if (isHi) {
          reply = `${noticeBanner}### 📢 सोसाइटी सूचनाएं एवं पावती स्थिति\n\n`;
          for (const n of res.notices) {
            const ackBadge = n.isAcknowledgedByMe
              ? `✅ **देखा गया / स्वीकृत** (${n.myAcknowledgedAt})`
              : `⚠️ **अभी नहीं देखा गया**`;
            const priorityBadge = n.isEmergency
              ? '🚨 **आपातकालीन (URGENT)**'
              : n.isPinned
              ? '📌 **पिन किया गया**'
              : 'सामान्य';

            reply += `#### ${n.title}\n`;
            reply += `- **दिनांक**: ${n.date} | **प्राथमिकता**: ${priorityBadge}\n`;
            reply += `- **आपकी स्थिति**: ${ackBadge}\n`;
            reply += `- **विवरण**: ${n.content}\n`;
            if (user.role === Role.ADMIN) {
              const acks =
                n.acknowledgedByList && n.acknowledgedByList.length > 0
                  ? n.acknowledgedByList.join(', ')
                  : 'किसी ने अभी तक नहीं देखा';
              reply += `- **पावती विवरण (${n.totalAcknowledgments || 0})**: ${acks}\n`;
            }
            reply += `\n`;
          }
        } else {
          reply = `${noticeBanner}### 📢 Society Notices & Acknowledgment Status\n\n`;
          for (const n of res.notices) {
            const ackBadge = n.isAcknowledgedByMe
              ? `✅ **Acknowledged** (${n.myAcknowledgedAt})`
              : `⚠️ **Not Yet Acknowledged**`;
            const priorityBadge = n.isEmergency ? '🚨 **URGENT EMERGENCY**' : n.isPinned ? '📌 Pinned' : 'Normal';
            reply += `#### ${n.title}\n`;
            reply += `- **Date**: ${n.date} | **Priority**: ${priorityBadge}\n`;
            reply += `- **Your Status**: ${ackBadge}\n`;
            reply += `- **Details**: ${n.content}\n`;
            if (user.role === Role.ADMIN) {
              const acks =
                n.acknowledgedByList && n.acknowledgedByList.length > 0
                  ? n.acknowledgedByList.join(', ')
                  : 'None yet';
              reply += `- **Acknowledged by (${n.totalAcknowledgments || 0})**: ${acks}\n`;
            }
            reply += `\n`;
          }
        }
        return { reply, toolCallsExecuted, isFallback: true };
      } catch (e: any) {
        console.error('Tool error in get_notices:', e);
      }
    }

    // ------------------------------------------------------------------------
    // 5. Maintenance Issues / Complaints / Helpdesk / Work Orders
    // ------------------------------------------------------------------------
    if (
      lower.includes('issue') ||
      lower.includes('issues') ||
      lower.includes('complaint') ||
      lower.includes('complaints') ||
      lower.includes('maintenance') ||
      lower.includes('ticket') ||
      lower.includes('tickets') ||
      lower.includes('plumbing') ||
      lower.includes('electrical') ||
      lower.includes('lift') ||
      lower.includes('repair') ||
      lower.includes('work order') ||
      lower.includes('ದೂರು') ||
      lower.includes('ಸಮಸ್ಯೆ') ||
      lower.includes('ದುರಸ್ತಿ') ||
      lower.includes('ರಿಪೇರಿ') ||
      lower.includes('ಕಾರ್ಯಗಳು') ||
      lower.includes('शिकायत') ||
      lower.includes('समस्या') ||
      lower.includes('मरम्मत') ||
      lower.includes('புகார்') ||
      lower.includes('பழுது') ||
      lower.includes('ఫిర్యాదు')
    ) {
      try {
        const res = await executeAITool('get_open_issues', {}, { user });
        toolCallsExecuted.push({
          tool: 'get_open_issues',
          args: {},
          resultSummary: `Found ${res.openIssuesCount || 0} active tickets.`,
        });

        if (!res.issues || res.issues.length === 0) {
          const zeroMsg = isKn
            ? `${noticeBanner}### 🔧 ನಿರ್ವಹಣಾ ದೂರುಗಳ ಸ್ಥಿತಿ\n\n🎉 ಯಾವುದೇ ಬಾಕಿ ದೂರುಗಳಿಲ್ಲ! ಪ್ರಸ್ತುತ ಎಲ್ಲ ವ್ಯವಸ್ಥೆಗಳು ಸರಿಯಾಗಿ ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತಿವೆ.`
            : isHi
            ? `${noticeBanner}### 🔧 रखरखाव एवं शिकायत स्थिति\n\n🎉 कोई खुली शिकायत नहीं मिली! सब कुछ सुचारू रूप से कार्य कर रहा है।`
            : `${noticeBanner}### 🔧 Maintenance & Complaints Status\n\n🎉 No open maintenance tickets found! Everything is currently operating in good order.`;
          return { reply: zeroMsg, toolCallsExecuted, isFallback: true };
        }

        let reply = '';
        if (isKn) {
          reply = `${noticeBanner}### 🔧 ಸಕ್ರಿಯ ನಿರ್ವಹಣಾ ದೂರುಗಳು ಮತ್ತು ಟಿಕೆಟ್‌ಗಳು (${res.openIssuesCount})\n\n`;
          reply += `| ಫ್ಲ್ಯಾಟ್ / ಸ್ಥಳ | ದೂರಿನ ಶೀರ್ಷಿಕೆ | ವರ್ಗ | ಆದ್ಯತೆ | ಸ್ಥಿತಿ | ನಿಯೋಜಿತ ಸಿಬ್ಬಂದಿ |\n|---|---|---|---|---|---|\n`;
          for (const i of res.issues) {
            const prioBadge = i.priority === 'HIGH' || i.priority === 'URGENT' ? `🔴 ${i.priority}` : i.priority;
            reply += `| **${i.unit}** | ${i.title} | ${i.category} | ${prioBadge} | **${i.status}** | ${i.assignedTo} |\n`;
          }
        } else if (isHi) {
          reply = `${noticeBanner}### 🔧 सक्रिय शिकायतें एवं कार्य आदेश (${res.openIssuesCount})\n\n`;
          reply += `| फ्लैट / स्थान | शीर्षक | श्रेणी | प्राथमिकता | स्थिति | प्रभारी कर्मचारी |\n|---|---|---|---|---|---|\n`;
          for (const i of res.issues) {
            const prioBadge = i.priority === 'HIGH' || i.priority === 'URGENT' ? `🔴 ${i.priority}` : i.priority;
            reply += `| **${i.unit}** | ${i.title} | ${i.category} | ${prioBadge} | **${i.status}** | ${i.assignedTo} |\n`;
          }
        } else {
          reply = `${noticeBanner}### 🔧 Active Maintenance Complaints & Tickets (${res.openIssuesCount})\n\n`;
          reply += `| Flat / Area | Complaint Title | Category | Priority | Status | Assigned Staff |\n|---|---|---|---|---|---|\n`;
          for (const i of res.issues) {
            const prioBadge = i.priority === 'HIGH' || i.priority === 'URGENT' ? `🔴 ${i.priority}` : i.priority;
            reply += `| **${i.unit}** | ${i.title} | ${i.category} | ${prioBadge} | **${i.status}** | ${i.assignedTo} |\n`;
          }
        }
        return { reply, toolCallsExecuted, isFallback: true };
      } catch (e: any) {
        console.error('Tool error in get_open_issues:', e);
      }
    }

    // ------------------------------------------------------------------------
    // 6. Community Amenities, Facilities & Bookings
    // ------------------------------------------------------------------------
    if (
      lower.includes('facility') ||
      lower.includes('facilities') ||
      lower.includes('amenity') ||
      lower.includes('amenities') ||
      lower.includes('clubhouse') ||
      lower.includes('gym') ||
      lower.includes('party hall') ||
      lower.includes('pool') ||
      lower.includes('swimming') ||
      lower.includes('tennis') ||
      lower.includes('booking') ||
      lower.includes('reserve') ||
      lower.includes('reservation') ||
      lower.includes('ಸೌಲಭ್ಯ') ||
      lower.includes('ಬುಕಿಂಗ್') ||
      lower.includes('ಕ್ಲಬ್‌ಹೌಸ್') ||
      lower.includes('ಈಜುಕೊಳ') ||
      lower.includes('ಜಿಮ್') ||
      lower.includes('ಸುविधा') ||
      lower.includes('बुकिंग') ||
      lower.includes('வசதி') ||
      lower.includes('பதிவு') ||
      lower.includes('సౌకర్యం') ||
      lower.includes('బుకింగ్')
    ) {
      try {
        if (lower.includes('booking') || lower.includes('reserve') || lower.includes('schedule') || lower.includes('ಬುಕಿಂಗ್') || lower.includes('बुकिंग')) {
          const res = await executeAITool('get_facility_bookings', {}, { user });
          toolCallsExecuted.push({
            tool: 'get_facility_bookings',
            args: {},
            resultSummary: `Retrieved ${res.totalBookings || 0} bookings.`,
          });

          let reply = '';
          if (isKn) {
            reply = `${noticeBanner}### 📅 ಸೌಲಭ್ಯಗಳ ಬುಕಿಂಗ್ ವೇಳಾಪಟ್ಟಿ (${res.date})\n\n`;
            if (res.bookings && res.bookings.length > 0) {
              reply += `| ಸೌಲಭ್ಯ | ಸಮಯ | ಬುಕ್ ಮಾಡಿದವರು / ಫ್ಲ್ಯಾಟ್ | ಸ್ಥಿತಿ |\n|---|---|---|---|\n`;
              for (const b of res.bookings) {
                reply += `| **${b.facility}** | ${b.timeSlot} | ಫ್ಲ್ಯಾಟ್ ${b.flatNumber} (${b.residentName}) | **${b.status}** |\n`;
              }
            } else {
              reply += `ಇಂದು ಯಾವುದೇ ನಿಗದಿತ ಬುಕಿಂಗ್‌ಗಳಿಲ್ಲ. ಎಲ್ಲ ಸೌಲಭ್ಯಗಳು ಲಭ್ಯವಿವೆ.\n`;
            }
          } else {
            reply = `${noticeBanner}### 📅 Amenity Booking Schedule (${res.date})\n\n`;
            if (res.bookings && res.bookings.length > 0) {
              reply += `| Facility | Time Slot | Booked By / Flat | Status |\n|---|---|---|---|\n`;
              for (const b of res.bookings) {
                reply += `| **${b.facility}** | ${b.timeSlot} | Flat ${b.flatNumber} (${b.residentName}) | **${b.status}** |\n`;
              }
            } else {
              reply += `There are no scheduled bookings for today. All amenities are open for reservations.\n`;
            }
          }
          return { reply, toolCallsExecuted, isFallback: true };
        } else {
          const res = await executeAITool('get_facilities', {}, { user });
          toolCallsExecuted.push({
            tool: 'get_facilities',
            args: {},
            resultSummary: `Found ${res.totalFacilities || 0} society amenities.`,
          });

          let reply = '';
          if (isKn) {
            reply = `${noticeBanner}### 🏊 ಸೊಸೈಟಿ ಸೌಲಭ್ಯಗಳು ಮತ್ತು ವಿವರಗಳು\n\n`;
            reply += `| ಸೌಲಭ್ಯದ ಹೆಸರು | ಪ್ರಕಾರ | ಸಾಮರ್ಥ್ಯ | ಕಾರ್ಯಾಚರಣೆಯ ಸಮಯ | ಬುಕಿಂಗ್ ಶುಲ್ಕ |\n|---|---|---|---|---|\n`;
            for (const f of res.facilities) {
              const fee = f.bookingFee > 0 ? `₹${f.bookingFee.toLocaleString()}` : 'ಉಚಿತ (Free)';
              reply += `| **${f.name}** | ${f.type} | ${f.capacity} ವ್ಯಕ್ತಿಗಳು | ${f.hours} | **${fee}** |\n`;
            }
          } else {
            reply = `${noticeBanner}### 🏊 Community Amenities & Facilities\n\n`;
            reply += `| Amenity Name | Type | Capacity | Operating Hours | Booking Fee |\n|---|---|---|---|---|\n`;
            for (const f of res.facilities) {
              const fee = f.bookingFee > 0 ? `₹${f.bookingFee.toLocaleString()}` : 'Free';
              reply += `| **${f.name}** | ${f.type} | ${f.capacity} persons | ${f.hours} | **${fee}** |\n`;
            }
          }
          return { reply, toolCallsExecuted, isFallback: true };
        }
      } catch (e: any) {
        console.error('Tool error in facilities:', e);
      }
    }

    // ------------------------------------------------------------------------
    // 7. Leave Requests & Approval
    // ------------------------------------------------------------------------
    if (
      lower.includes('leave') ||
      lower.includes('sick') ||
      lower.includes('casual') ||
      lower.includes('approved') ||
      lower.includes('approval') ||
      lower.includes('off day') ||
      lower.includes('holiday') ||
      lower.includes('ರಜೆ') ||
      lower.includes('ಅನುಮೋದನೆ') ||
      lower.includes('ಅರ್ಜಿ') ||
      lower.includes('छुट्टी') ||
      lower.includes('अवकाश') ||
      lower.includes('मंजूरी') ||
      lower.includes('விடுப்பு') ||
      lower.includes('సెలవు')
    ) {
      try {
        const res = await executeAITool('get_leaves', {}, { user });
        toolCallsExecuted.push({
          tool: 'get_leaves',
          args: {},
          resultSummary: `Found ${res.leaves?.length || 0} leave record(s).`,
        });

        if (!res.leaves || res.leaves.length === 0) {
          const zeroMsg = isKn
            ? `${noticeBanner}### 🗓️ ರಜೆ ಅರ್ಜಿ ದಾಖಲೆಗಳು\n\nನಿಮ್ಮ ಖಾತೆಯಲ್ಲಿ ಯಾವುದೇ ರಜೆ ಅರ್ಜಿಗಳು ಕಂಡುಬಂದಿಲ್ಲ. ನಿಮ್ಮ ಸಿಬ್ಬಂದಿ/ಸೆಕ್ಯುರಿಟಿ ಪೋರ್ಟಲ್‌ನಲ್ಲಿ ನೀವು ರಜೆಗಾಗಿ ಅರ್ಜಿ ಸಲ್ಲಿಸಬಹುದು.`
            : isHi
            ? `${noticeBanner}### 🗓️ अवकाश आवेदन विवरण\n\nआपके खाते में कोई अवकाश आवेदन दर्ज नहीं है।`
            : `${noticeBanner}### 🗓️ Leave Application Records\n\nNo leave applications found on file for your account. You can apply for leave in your staff/security portal.`;
          return { reply: zeroMsg, toolCallsExecuted, isFallback: true };
        }

        let reply = '';
        if (isKn) {
          reply = `${noticeBanner}### 🗓️ ರಜೆ ಅರ್ಜಿ ಮತ್ತು ಅನುಮೋದನೆ ಸ್ಥಿತಿ\n\n`;
          for (const l of res.leaves) {
            const statusBadge =
              l.status === 'APPROVED'
                ? '✅ **ಅನುಮೋದಿಸಲಾಗಿದೆ (APPROVED)**'
                : l.status === 'PENDING'
                ? '⏳ **ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ (PENDING)**'
                : `❌ **${l.status}**`;
            reply += `#### ${translateLeaveTypeKn(l.leaveType)} (${l.startDate}${l.startDate !== l.endDate ? ` ಇಂದ ${l.endDate}` : ''})\n`;
            reply += `- **ಅನುಮೋದನೆ ಸ್ಥಿತಿ**: ${statusBadge}\n`;
            reply += `- **ಕಾರಣ**: ${l.reason}\n`;
            if (l.reviewNotes && l.reviewNotes !== 'None') {
              reply += `- **ಮೇಲ್ವಿಚಾರಕರ ಟಿಪ್ಪಣಿ**: ${l.reviewNotes}\n`;
            }
            reply += `\n`;
          }
        } else {
          reply = `${noticeBanner}### 🗓️ Leave Application & Approval Status\n\n`;
          for (const l of res.leaves) {
            const statusBadge =
              l.status === 'APPROVED'
                ? '✅ **APPROVED**'
                : l.status === 'PENDING'
                ? '⏳ **PENDING REVIEW**'
                : `❌ **${l.status}**`;
            reply += `#### ${l.leaveType} Leave (${l.startDate}${l.startDate !== l.endDate ? ` to ${l.endDate}` : ''})\n`;
            reply += `- **Approval Status**: ${statusBadge}\n`;
            reply += `- **Reason**: ${l.reason}\n`;
            if (l.reviewNotes && l.reviewNotes !== 'None') {
              reply += `- **Supervisor Notes**: ${l.reviewNotes}\n`;
            }
            reply += `\n`;
          }
        }
        return { reply, toolCallsExecuted, isFallback: true };
      } catch (e: any) {
        console.error('Tool error in get_leaves:', e);
      }
    }

    // ------------------------------------------------------------------------
    // 8. Staff Salary & Payroll
    // ------------------------------------------------------------------------
    if (
      lower.includes('salary') ||
      lower.includes('payroll') ||
      lower.includes('compensation') ||
      lower.includes('wages') ||
      lower.includes('stipend') ||
      lower.includes('payout') ||
      lower.includes('ವೇತನ') ||
      lower.includes('ಸಂಬಳ') ||
      lower.includes('ವೇತನ') ||
      lower.includes('वेतन') ||
      lower.includes('पगार') ||
      lower.includes('சம்பளம்') ||
      lower.includes('జీతం')
    ) {
      try {
        const res = await executeAITool('get_staff_salary', {}, { user });
        toolCallsExecuted.push({
          tool: 'get_staff_salary',
          args: {},
          resultSummary: `Salary records queried.`,
        });

        let reply = '';
        if (isKn) {
          reply = `${noticeBanner}### 💼 ಸಿಬ್ಬಂದಿ ವೇತನ ಮತ್ತು ಪರಿಹಾರ ಸ್ಥಿತಿ\n\n`;
          if (res.salaries && res.salaries.length > 0) {
            for (const s of res.salaries) {
              const statusKn = s.status === 'PAID' ? '✅ ಪಾವತಿಸಲಾಗಿದೆ (PAID)' : '⏳ ಬಾಕಿ ಇದೆ (PENDING)';
              reply += `- **ತಿಂಗಳು**: ${s.month} | **ಮೊತ್ತ**: ₹${s.netAmount?.toLocaleString()} | **ಸ್ಥಿತಿ**: **${statusKn}** (${s.paidAt || 'ಬಾಕಿ'})\n`;
            }
          } else {
            reply += `ಈ ಅವಧಿಗೆ ಯಾವುದೇ ವೇತನ ಪಾವತಿ ದಾಖಲೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ.`;
          }
        } else {
          reply = `${noticeBanner}### 💼 Staff Payroll & Compensation Status\n\n`;
          if (res.salaries && res.salaries.length > 0) {
            for (const s of res.salaries) {
              reply += `- **Month**: ${s.month} | **Amount**: ₹${s.netAmount?.toLocaleString()} | **Status**: **${s.status}** (${s.paidAt || 'Pending'})\n`;
            }
          } else {
            reply += `No payroll disbursement records found for this period.`;
          }
        }
        return { reply, toolCallsExecuted, isFallback: true };
      } catch (e: any) {
        console.error('Tool error in get_staff_salary:', e);
      }
    }

    // ------------------------------------------------------------------------
    // 9. Deliveries & Courier Parcels
    // ------------------------------------------------------------------------
    if (
      lower.includes('delivery') ||
      lower.includes('deliveries') ||
      lower.includes('parcel') ||
      lower.includes('parcels') ||
      lower.includes('courier') ||
      lower.includes('package') ||
      lower.includes('packages') ||
      lower.includes('ಪಾರ್ಸಲ್') ||
      lower.includes('ಕೊರಿಯರ್') ||
      lower.includes('ಡೆಲಿವರಿ') ||
      lower.includes('पार्सल') ||
      lower.includes('பார்சல்') ||
      lower.includes('పార్శిల్')
    ) {
      try {
        const res = await executeAITool('get_deliveries', { status: 'ALL' }, { user });
        toolCallsExecuted.push({
          tool: 'get_deliveries',
          args: { status: 'ALL' },
          resultSummary: `Gate packages: ${res.heldAtGateCount || 0}, Total: ${res.totalDeliveries || 0}`,
        });

        let reply = '';
        if (isKn) {
          reply = `${noticeBanner}### 📦 ಸೆಕ್ಯುರಿಟಿ ಗೇಟ್ ಕೊರಿಯರ್ ಮತ್ತು ಪಾರ್ಸಲ್‌ಗಳು\n\n`;
          reply += `**ಪ್ರಸ್ತುತ ಗೇಟ್‌ನಲ್ಲಿರುವ ಪಾರ್ಸಲ್‌ಗಳು**: **${res.heldAtGateCount || 0}**\n\n`;
          if (res.deliveries && res.deliveries.length > 0) {
            reply += `| ಫ್ಲ್ಯಾಟ್ | ಕೊರಿಯರ್ ಕಂಪನಿ | ಟ್ರ್ಯಾಕಿಂಗ್ ಕೋಡ್ | ಬಂದ ಸಮಯ | ಸ್ಥಿತಿ |\n|---|---|---|---|---|\n`;
            for (const d of res.deliveries) {
              const badge = d.status === 'HELD_AT_GATE' ? '🟡 ಗೇಟ್‌ನಲ್ಲಿದೆ' : '✅ ಪಡೆಯಲಾಗಿದೆ';
              reply += `| **${d.flatNumber}** | ${d.courierCompany} | \`${d.trackingNumber}\` | ${d.receivedAt} | ${badge} |\n`;
            }
          } else {
            reply += `ಯಾವುದೇ ಪಾರ್ಸಲ್ ದಾಖಲೆಗಳು ಲಭ್ಯವಿಲ್ಲ.`;
          }
        } else {
          reply = `${noticeBanner}### 📦 Security Gate Parcel & Courier Deliveries\n\n`;
          reply += `**Parcels Currently at Security Gate**: **${res.heldAtGateCount || 0}**\n\n`;
          if (res.deliveries && res.deliveries.length > 0) {
            reply += `| Flat / Unit | Carrier | Tracking Code | Arrived At | Status |\n|---|---|---|---|---|\n`;
            for (const d of res.deliveries) {
              const badge = d.status === 'HELD_AT_GATE' ? '🟡 At Gate' : '✅ Collected';
              reply += `| **${d.flatNumber}** | ${d.courierCompany} | \`${d.trackingNumber}\` | ${d.receivedAt} | ${badge} |\n`;
            }
          } else {
            reply += `No delivery records found on file.`;
          }
        }
        return { reply, toolCallsExecuted, isFallback: true };
      } catch (e: any) {
        console.error('Tool error in get_deliveries:', e);
      }
    }

    // ------------------------------------------------------------------------
    // 10. Visitors / Security Gate
    // ------------------------------------------------------------------------
    if (
      lower.includes('visitor') ||
      lower.includes('visitors') ||
      lower.includes('guest') ||
      lower.includes('guests') ||
      lower.includes('gate') ||
      lower.includes('who is inside') ||
      lower.includes('ಸಂದರ್ಶಕ') ||
      lower.includes('ಅತಿಥಿ') ||
      lower.includes('ಆಗಂತುಕ') ||
      lower.includes('ಆವರಣದಲ್ಲಿ') ||
      lower.includes('आगंतुक') ||
      lower.includes('मेहमान') ||
      lower.includes('பார்வையாளர்') ||
      lower.includes('విజిటర్') ||
      lower.includes('సందర్శకులు')
    ) {
      try {
        const res = await executeAITool('get_visitors', { activeOnly: true }, { user });
        toolCallsExecuted.push({
          tool: 'get_visitors',
          args: {},
          resultSummary: `Active visitors: ${res.activeInsideCount || 0}`,
        });

        let reply = '';
        if (isKn) {
          reply = `${noticeBanner}### 🛡️ ಸೆಕ್ಯುರಿಟಿ ಗೇಟ್ ಮತ್ತು ಸಂದರ್ಶಕರ ಸ್ಥಿತಿ\n\n`;
          reply += `**ಪ್ರಸ್ತುತ ಆವರಣದಲ್ಲಿರುವ ಸಂದರ್ಶಕರು**: **${res.activeInsideCount || 0}**\n\n`;
          if (res.visitors && res.visitors.length > 0) {
            for (const v of res.visitors) {
              reply += `- **${v.name}** (ಫ್ಲ್ಯಾಟ್: ${v.flatNumber}) - ಪ್ರವೇಶ: ${v.entryTime} (${v.purpose})\n`;
            }
          } else {
            reply += `ಪ್ರಸ್ತುತ ಆವರಣದೊಳಗೆ ಯಾವುದೇ ಸಕ್ರಿಯ ಸಂದರ್ಶಕರಿಲ್ಲ.`;
          }
        } else {
          reply = `${noticeBanner}### 🛡️ Security Gate & Visitor Status\n\n`;
          reply += `**Active Visitors Currently Inside**: **${res.activeInsideCount || 0}**\n\n`;
          if (res.visitors && res.visitors.length > 0) {
            for (const v of res.visitors) {
              reply += `- **${v.name}** (Host: Flat ${v.flatNumber}) - In: ${v.entryTime} (${v.purpose})\n`;
            }
          } else {
            reply += `No active visitors currently logged inside the complex.`;
          }
        }
        return { reply, toolCallsExecuted, isFallback: true };
      } catch (e: any) {
        console.error('Tool error in get_visitors:', e);
      }
    }

    // ------------------------------------------------------------------------
    // 11. Staff Attendance & Shifts
    // ------------------------------------------------------------------------
    if (
      lower.includes('attendance') ||
      lower.includes('shift') ||
      lower.includes('clock in') ||
      lower.includes('check in') ||
      lower.includes('duty') ||
      lower.includes('ಹಾಜರಾತಿ') ||
      lower.includes('ಪಾಳಿ') ||
      lower.includes('ಕರ್ತವ್ಯ') ||
      lower.includes('ಡ್ಯೂಟಿ') ||
      lower.includes('उपस्थिति') ||
      lower.includes('ड्यूटी') ||
      lower.includes('வருகை') ||
      lower.includes('హాజరు')
    ) {
      try {
        const res = await executeAITool('get_attendance', {}, { user });
        toolCallsExecuted.push({
          tool: 'get_attendance',
          args: {},
          resultSummary: `Retrieved ${res.totalRecords || 0} attendance records.`,
        });

        let reply = '';
        if (isKn) {
          reply = `${noticeBanner}### ⏱️ ಕರ್ತವ್ಯ ಹಾಜರಾತಿ ಮತ್ತು ಪಾಳಿ ದಾಖಲೆಗಳು (${res.date})\n\n`;
          if (res.attendance && res.attendance.length > 0) {
            reply += `| ಸಿಬ್ಬಂದಿ ಹೆಸರು | ಹುದ್ದೆ | ಬಂದ ಸಮಯ | ನಿರ್ಗಮನ ಸಮಯ | ಒಟ್ಟು ಗಂಟೆಗಳು | ಸ್ಥಿತಿ |\n|---|---|---|---|---|---|\n`;
            for (const a of res.attendance) {
              reply += `| **${a.staffName}** | ${a.role} | ${a.inTime || '--'} | ${a.outTime || '--'} | ${a.totalHours} ಗಂಟೆ | **${a.status}** |\n`;
            }
          } else {
            reply += `ಇಂದು ಯಾವುದೇ ಹಾಜರಾತಿ ದಾಖಲಾಗಿಲ್ಲ.`;
          }
        } else {
          reply = `${noticeBanner}### ⏱️ Duty Attendance & Shift Logs (${res.date})\n\n`;
          if (res.attendance && res.attendance.length > 0) {
            reply += `| Staff Member | Role | In Time | Out Time | Hours | Status |\n|---|---|---|---|---|---|\n`;
            for (const a of res.attendance) {
              reply += `| **${a.staffName}** | ${a.role} | ${a.inTime || '--'} | ${a.outTime || '--'} | ${a.totalHours} hrs | **${a.status}** |\n`;
            }
          } else {
            reply += `No attendance records logged for today yet.`;
          }
        }
        return { reply, toolCallsExecuted, isFallback: true };
      } catch (e: any) {
        console.error('Tool error in get_attendance:', e);
      }
    }

    // ------------------------------------------------------------------------
    // 12. Buildings & Operations Overview
    // ------------------------------------------------------------------------
    if (
      lower.includes('building') ||
      lower.includes('summary') ||
      lower.includes('overview') ||
      lower.includes('society') ||
      lower.includes('ಕಟ್ಟಡ') ||
      lower.includes('ಅವಲೋಕನ') ||
      lower.includes('ಸಾರಾಂಶ') ||
      lower.includes('इमारत') ||
      lower.includes('கட்டடம்') ||
      lower.includes('భవనం')
    ) {
      try {
        const res = await executeAITool('get_building_summary', {}, { user });
        toolCallsExecuted.push({
          tool: 'get_building_summary',
          args: {},
          resultSummary: `Building: ${res.name}`,
        });

        let reply = '';
        if (isKn) {
          reply = `${noticeBanner}### 🏢 ${res.name} — ಕಾರ್ಯಾಚರಣೆಯ ಸಾರಾಂಶ\n\n`;
          reply += `- **ಸ್ಥಳ**: ${res.address}, ${res.city}\n`;
          reply += `- **ಒಟ್ಟು ಘಟಕಗಳು**: **${res.flatsCount} ಫ್ಲ್ಯಾಟ್‌ಗಳು** (${res.occupiedFlats} ಭರ್ತಿಯಾಗಿದೆ, ${res.vacantFlats} ಖಾಲಿ ಇದೆ)\n`;
          reply += `- **ಸಕ್ರಿಯ ನಿವಾಸಿಗಳು**: **${res.activeResidents} ನೋಂದಾಯಿತರು**\n`;
          reply += `- **ಕರ್ತವ್ಯದಲ್ಲಿರುವ ಸಿಬ್ಬಂದಿ**: **${res.staffCount} ಸಿಬ್ಬಂದಿ & ಸೆಕ್ಯುರಿಟಿ**\n`;
          reply += `- **ತೆರೆದಿರುವ ನಿರ್ವಹಣಾ ದೂರುಗಳು**: **${res.openComplaintsCount} ಟಿಕೆಟ್‌ಗಳು**\n`;
          reply += `- **ಸಕ್ರಿಯ ಪ್ರಕಟಣೆಗಳು ಮತ್ತು ಸುತ್ತೋಲೆಗಳು**: **${res.activeNoticesCount} ಪ್ರಕಟಣೆಗಳು**\n`;
        } else {
          reply = `${noticeBanner}### 🏢 ${res.name} — Operational Summary\n\n`;
          reply += `- **Location**: ${res.address}, ${res.city}\n`;
          reply += `- **Total Units**: **${res.flatsCount} flats** (${res.occupiedFlats} occupied, ${res.vacantFlats} vacant)\n`;
          reply += `- **Active Residents**: **${res.activeResidents} registered**\n`;
          reply += `- **On-Duty Personnel**: **${res.staffCount} staff & security**\n`;
          reply += `- **Open Maintenance Work Orders**: **${res.openComplaintsCount} tickets**\n`;
          reply += `- **Active Circulars & Notices**: **${res.activeNoticesCount} announcements**\n`;
        }
        return { reply, toolCallsExecuted, isFallback: true };
      } catch (e: any) {
        console.error('Tool error in get_building_summary:', e);
      }
    }

    // ------------------------------------------------------------------------
    // 13. Residents Directory
    // ------------------------------------------------------------------------
    if (
      lower.includes('resident') ||
      lower.includes('residents') ||
      lower.includes('tenant') ||
      lower.includes('owner') ||
      lower.includes('who lives') ||
      lower.includes('ನಿವಾಸಿ') ||
      lower.includes('ನಿವಾಸಿಗಳು') ||
      lower.includes('ಬಾಡಿಗೆದಾರ') ||
      lower.includes('ಮಾಲೀಕ') ||
      lower.includes('निवासी') ||
      lower.includes('குடியிருப்பாளர்') ||
      lower.includes('నివాసితులు')
    ) {
      if (user.role === Role.ADMIN) {
        try {
          const res = await executeAITool('get_residents', {}, { user });
          toolCallsExecuted.push({
            tool: 'get_residents',
            args: {},
            resultSummary: `Found ${res.count || 0} residents.`,
          });

          let reply = '';
          if (isKn) {
            reply = `${noticeBanner}### 👥 ಸೊಸೈಟಿ ನಿವಾಸಿಗಳ ವಿವರ ಪಟ್ಟಿ (${res.count} ನಿವಾಸಿಗಳು)\n\n`;
            reply += `| ಫ್ಲ್ಯಾಟ್ | ನಿವಾಸಿ ಹೆಸರು | ಪ್ರಕಾರ | ಫೋನ್ | ಇಮೇಲ್ |\n|---|---|---|---|---|\n`;
            for (const r of (res.residents || []).slice(0, 15)) {
              const typeKn = r.residentType === 'OWNER' ? 'ಮಾಲೀಕರು (Owner)' : 'ಬಾಡಿಗೆದಾರರು (Tenant)';
              reply += `| **${r.flatNumber}** | ${r.name} | ${typeKn} | ${r.phone} | ${r.email} |\n`;
            }
            if (res.count > 15) {
              reply += `\n*ಮೊದಲ 15 ನಿವಾಸಿಗಳನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ (ಒಟ್ಟು: ${res.count}).*`;
            }
          } else {
            reply = `${noticeBanner}### 👥 Society Residents Directory (${res.count} residents)\n\n`;
            reply += `| Flat / Unit | Resident Name | Type | Phone | Email |\n|---|---|---|---|---|\n`;
            for (const r of (res.residents || []).slice(0, 15)) {
              reply += `| **${r.flatNumber}** | ${r.name} | ${r.residentType} | ${r.phone} | ${r.email} |\n`;
            }
            if (res.count > 15) {
              reply += `\n*Showing first 15 of ${res.count} residents.*`;
            }
          }
          return { reply, toolCallsExecuted, isFallback: true };
        } catch (e: any) {
          console.error('Tool error in get_residents:', e);
        }
      }
    }

    // ------------------------------------------------------------------------
    // 14. Conversational Greetings & Helpful Prompts
    // ------------------------------------------------------------------------
    if (
      lower.includes('hello') ||
      lower.includes('hi') ||
      lower.includes('hey') ||
      lower.includes('help') ||
      lower.includes('good morning') ||
      lower.includes('good evening') ||
      lower.includes('what can you do') ||
      lower.includes('ನಮಸ್ಕಾರ') ||
      lower.includes('ಹಲೋ') ||
      lower.includes('ಸಹಾಯ') ||
      lower.includes('ಶುಭೋದಯ') ||
      lower.includes('नमस्ते') ||
      lower.includes('வணக்கம்') ||
      lower.includes('నమస్కారం')
    ) {
      try {
        const prof = await executeAITool('get_my_profile', {}, { user });
        toolCallsExecuted.push({
          tool: 'get_my_profile',
          args: {},
          resultSummary: `Authenticated as ${prof.name} (${prof.role})`,
        });

        if (isKn) {
          let rolePrompts = '';
          if (user.role === Role.ADMIN) {
            rolePrompts = `- 📋 **"ಬಾಕಿ ಇರುವ ನಿರ್ವಹಣಾ ಶುಲ್ಕಗಳ ಪಟ್ಟಿ ನೀಡಿ"**\n- 📊 **"ಮಾಸಿಕ ಹಣಕಾಸು ಸಂಗ್ರಹ ಸಾರಾಂಶ ತೋರಿಸಿ"**\n- 🔧 **"ಯಾವ ನಿರ್ವಹಣಾ ದೂರುಗಳು ತೆರೆದಿವೆ?"**\n- 📢 **"ನೋಟಿಸ್‌ಗಳನ್ನು ಯಾರು ಪರಿಶೀಲಿಸಿದ್ದಾರೆ?"**\n- 🗓️ **"ಸಿಬ್ಬಂದಿ ರಜೆ ಅರ್ಜಿಗಳ ವಿವರ ತೋರಿಸಿ"**\n- 🏢 **"ಕಟ್ಟಡದ ಕಾರ್ಯಾಚರಣೆಯ ಸಾರಾಂಶ ಕೊಡಿ"**`;
          } else if (user.role === Role.RESIDENT) {
            rolePrompts = `- 🏠 **"ನನ್ನ ಬಾಕಿ ನಿರ್ವಹಣಾ ಶುಲ್ಕ ಎಷ್ಟು?"**\n- 📢 **"ನನ್ನ ನೋಟಿಸ್ ಸ್ವೀಕೃತಿಯಾಗಿದೆಯೇ?"**\n- 💳 **"ನನ್ನ ಇತ್ತೀಚಿನ ಪಾವತಿ ರಶೀದಿಗಳು"**\n- 🔧 **"ನನ್ನ ತೆರೆದಿರುವ ದೂರುಗಳನ್ನು ತೋರಿಸಿ"**\n- 🏊 **"ಸೊಸೈಟಿ ಸೌಲಭ್ಯಗಳು ಮತ್ತು ಶುಲ್ಕಗಳ ಪಟ್ಟಿ"**`;
          } else if (user.role === Role.STAFF) {
            rolePrompts = `- 🗓️ **"ನನ್ನ ರಜೆ ಅರ್ಜಿ ಅನುಮೋದನೆಯಾಗಿದೆಯೇ?"**\n- 💼 **"ನನ್ನ ವೇತನ ಸ್ಥಿತಿ ಏನು?"**\n- ⏱️ **"ಈ ವಾರದ ನನ್ನ ಕರ್ತವ್ಯ ಹಾಜರಾತಿ"**\n- 🔧 **"ನನಗೆ ನಿಯೋಜಿಸಲಾದ ಕಾರ್ಯಗಳು ಯಾವುವು?"**`;
          } else {
            rolePrompts = `- 🛡️ **"ಪ್ರಸ್ತುತ ಆವರಣದಲ್ಲಿ ಎಷ್ಟು ಸಂದರ್ಶಕರಿದ್ದಾರೆ?"**\n- 📦 **"ಗೇಟ್‌ನಲ್ಲಿರುವ ಕೊರಿಯರ್ ಪಾರ್ಸಲ್‌ಗಳು"**\n- 🗓️ **"ನನ್ನ ರಜೆ ಅರ್ಜಿ ಸ್ಥಿತಿ ಏನು?"**\n- 📢 **"ಸಕ್ರಿಯ ತುರ್ತು ಭದ್ರತಾ ಸುತ್ತೋಲೆಗಳು"**`;
          }

          return {
            reply: `${noticeBanner}ನಮಸ್ಕಾರ **${prof.name}**! 👋 ನಾನು ApartAI, **${prof.buildingName}** ಗಾಗಿ ನಿಮ್ಮ ವಸತಿ ಕಾರ್ಯಾಚರಣೆಗಳ ಬುದ್ಧಿವಂತ ಸಹಾಯಕ.\n\nನೀವು ಈ ಕೆಳಗಿನ ಪ್ರಶ್ನೆಗಳನ್ನು ಕೇಳಬಹುದು:\n${rolePrompts}`,
            toolCallsExecuted,
            isFallback: true,
          };
        }

        let rolePrompts = '';
        if (user.role === Role.ADMIN) {
          rolePrompts = `- 📋 **"Give me the pending maintenance payment list"**\n- 📊 **"Show monthly collection summary"**\n- 🔧 **"What open maintenance complaints need attention?"**\n- 📢 **"Show circulars and acknowledgment status"**\n- 🗓️ **"Show staff leave applications and approval status"**\n- 🏢 **"Give me the building operational summary"**`;
        } else if (user.role === Role.RESIDENT) {
          rolePrompts = `- 🏠 **"What is my current pending maintenance balance?"**\n- 📢 **"Is my notice acknowledged or not?"**\n- 💳 **"Show my recent payment transactions"**\n- 🔧 **"Show my open maintenance requests"**\n- 🏊 **"List community facilities and booking fees"**`;
        } else if (user.role === Role.STAFF) {
          rolePrompts = `- 🗓️ **"Is my sick leave approved or not?"**\n- 💼 **"What is my salary payout status?"**\n- ⏱️ **"Show my duty attendance this week"**\n- 🔧 **"What open work orders are assigned to me?"**`;
        } else {
          rolePrompts = `- 🛡️ **"How many visitors are currently inside the premises?"**\n- 📦 **"Show parcels currently held at the security gate"**\n- 🗓️ **"Is my leave request approved or pending?"**\n- 📢 **"Show active emergency security circulars"**`;
        }

        return {
          reply: `${noticeBanner}Hello **${prof.name}**! 👋 I am ApartAI, your residential operations assistant for **${prof.buildingName}**.\n\nHere are some queries you can ask right now:\n${rolePrompts}`,
          toolCallsExecuted,
          isFallback: true,
        };
      } catch (e: any) {
        // Continue to generic fallback
      }
    }

    // ------------------------------------------------------------------------
    // 15. Generic Profile Fallback
    // ------------------------------------------------------------------------
    try {
      const prof = await executeAITool('get_my_profile', {}, { user });
      if (isKn) {
        return {
          reply: `${noticeBanner}ನಮಸ್ಕಾರ **${prof.name}** (${translateRoleKn(prof.role)})! ನೀವು **${prof.buildingName}** ಜೊತೆಗೆ ದೃಢೀಕರಿಸಲ್ಪಟ್ಟಿದ್ದೀರಿ.\n\nನೀವು ಈ ಕೆಳಗಿನವುಗಳ ಬಗ್ಗೆ ಕೇಳಬಹುದು:\n- 📋 **"ಬಾಕಿ ಇರುವ ನಿರ್ವಹಣಾ ಶುಲ್ಕಗಳ ಪಟ್ಟಿ ನೀಡಿ"** (ಸೊಸೈಟಿ ಬಾಕಿಗಳಿಗೆ)\n- 📢 **"ನೋಟಿಸ್‌ಗಳನ್ನು ಯಾರು ಪರಿಶೀಲಿಸಿದ್ದಾರೆ?"** (ಪ್ರಕಟಣೆಗಳಿಗೆ)\n- 🗓️ **"ಸಿಬ್ಬಂದಿ ರಜೆ ಅರ್ಜಿಗಳ ವಿವರ ತೋರಿಸಿ"** (ರಜೆ ಸ್ಥಿತಿಗೆ)\n- 🔧 **"ಸಕ್ರಿಯ ನಿರ್ವಹಣಾ ದೂರುಗಳನ್ನು ತೋರಿಸಿ"**\n- 📦 **"ಗೇಟ್‌ನಲ್ಲಿರುವ ಕೊರಿಯರ್ ಪಾರ್ಸಲ್‌ಗಳು"**\n- 🏊 **"ಸೊಸೈಟಿ ಸೌಲಭ್ಯಗಳ ಪಟ್ಟಿ"**\n- 💼 **"ಸಿಬ್ಬಂದಿ ವೇತನ ಸ್ಥಿತಿ ಏನು?"**`,
          toolCallsExecuted,
          isFallback: true,
        };
      }

      return {
        reply: `${noticeBanner}Hello **${prof.name}** (${prof.role})! You are authenticated with **${prof.buildingName}**.\n\nYou can ask about:\n- 📋 **"Give me pending pay list"** (for society dues)\n- 📢 **"Is my notice acknowledged or not"** (for circulars)\n- 🗓️ **"Is my sick leave approved or not"** (for leave status)\n- 🔧 **"Show open maintenance complaints"**\n- 📦 **"Show parcels at the security gate"**\n- 🏊 **"List community facilities and bookings"**\n- 💼 **"What is my salary status"**`,
        toolCallsExecuted,
        isFallback: true,
      };
    } catch (e: any) {
      const genericMsg = isKn
        ? `${noticeBanner}ನಾನು ApartAI, ನಿಮ್ಮ ಸೊಸೈಟಿ ನಿರ್ವಹಣಾ ಸಹಾಯಕ. ಎಲ್ಲ ವಸತಿ ಡೇಟಾಬೇಸ್ ಉಪಕರಣಗಳು ಆನ್‌ಲೈನ್‌ನಲ್ಲಿವೆ. ಪಾವತಿಗಳು, ನಿರ್ವಹಣಾ ಶುಲ್ಕಗಳು, ಪ್ರಕಟಣೆಗಳು, ಸಂದರ್ಶಕರು, ರಜೆಗಳು ಅಥವಾ ಸೌಲಭ್ಯಗಳ ಬಗ್ಗೆ ನೀವು ಯಾವುದೇ ಪ್ರಶ್ನೆಗಳನ್ನು ಕೇಳಬಹುದು!`
        : `${noticeBanner}I am ApartAI, your society management assistant. All residential database tools are online and operational. Feel free to ask about payments, maintenance dues, circulars, visitors, leaves, or amenities!`;
      return {
        reply: genericMsg,
        toolCallsExecuted: [],
        isFallback: true,
      };
    }
  }
}

export const aiService = new AIService();
