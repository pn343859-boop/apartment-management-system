import fs from 'fs';
import path from 'path';

const PREFERENCES_FILE = path.resolve(__dirname, '../../data/user_preferences.json');

interface UserPreference {
  language: string;
  updatedAt: string;
}

function loadPreferences(): Record<string, UserPreference> {
  try {
    if (fs.existsSync(PREFERENCES_FILE)) {
      const data = fs.readFileSync(PREFERENCES_FILE, 'utf8');
      return JSON.parse(data);
    }
  } catch (e) {
    console.warn('Could not read user_preferences.json:', e);
  }
  return {};
}

function savePreferences(prefs: Record<string, UserPreference>) {
  try {
    const dir = path.dirname(PREFERENCES_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(PREFERENCES_FILE, JSON.stringify(prefs, null, 2), 'utf8');
  } catch (e) {
    console.warn('Could not save user_preferences.json:', e);
  }
}

export function getUserLanguage(userId: string): string {
  const prefs = loadPreferences();
  return prefs[userId]?.language || 'en';
}

export function setUserLanguage(userId: string, language: string): string {
  const normalized = (language || 'en').toLowerCase().trim();
  const prefs = loadPreferences();
  prefs[userId] = {
    language: normalized,
    updatedAt: new Date().toISOString(),
  };
  savePreferences(prefs);
  return normalized;
}
