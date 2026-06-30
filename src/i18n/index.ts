import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { config } from '../config.js';
import { en } from './locales/en.js';
import { tr } from './locales/tr.js';
import { de } from './locales/de.js';
import { fr } from './locales/fr.js';
import { es } from './locales/es.js';
import { pt } from './locales/pt.js';
import { ru } from './locales/ru.js';
import { pl } from './locales/pl.js';
import { nl } from './locales/nl.js';
import { it } from './locales/it.js';
import { ro } from './locales/ro.js';
import { ar } from './locales/ar.js';

export type Dict = Record<string, string>;

const DICTS: Record<string, Dict> = { en, tr, de, fr, es, pt, ru, pl, nl, it, ro, ar };

export const LOCALE_NAMES: Record<string, string> = {
    en: 'English',
    tr: 'Türkçe',
    de: 'Deutsch',
    fr: 'Français',
    es: 'Español',
    pt: 'Português',
    ru: 'Русский',
    pl: 'Polski',
    nl: 'Nederlands',
    it: 'Italiano',
    ro: 'Română',
    ar: 'العربية',
};

const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../data');
const CONFIG_FILE = join(DATA_DIR, 'bot-config.json');

function isLocale(x: unknown): x is string {
    return typeof x === 'string' && x in DICTS;
}

function loadLocale(): string {
    try {
        const obj = JSON.parse(readFileSync(CONFIG_FILE, 'utf-8'));
        if (isLocale(obj?.locale)) return obj.locale;
    } catch {
    }
    const envLoc = (config.locale || '').toLowerCase();
    return isLocale(envLoc) ? envLoc : 'en';
}

let current: string = loadLocale();

export function getLocale(): string {
    return current;
}

export function availableLocales(): string[] {
    return Object.keys(DICTS);
}

export function setLocale(loc: string): boolean {
    if (!isLocale(loc)) return false;
    current = loc;
    try {
        mkdirSync(DATA_DIR, { recursive: true });
        let obj: Record<string, unknown> = {};
        try {
            obj = JSON.parse(readFileSync(CONFIG_FILE, 'utf-8'));
        } catch {
        }
        obj.locale = loc;
        writeFileSync(CONFIG_FILE, JSON.stringify(obj, null, 2));
    } catch (e: any) {
        console.error('[i18n] Failed to save locale:', e?.message);
    }
    return true;
}

export function t(key: string, vars?: Record<string, string | number>): string {
    let s = DICTS[current]?.[key] ?? DICTS.en[key] ?? key;
    if (vars) {
        for (const [k, v] of Object.entries(vars)) {
            s = s.split(`{${k}}`).join(String(v));
        }
    }
    return s;
}
