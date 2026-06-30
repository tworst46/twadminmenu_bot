
import { EmbedBuilder, type Client } from 'discord.js';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { config } from '../config.js';
import * as bridge from '../bridge/agent-client.js';
import { t } from '../i18n/index.js';

const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../data');
const CONFIG_FILE = join(DATA_DIR, 'event-config.json');

export interface EventConfig {
    channelId: string | null;
    mentionRoleId: string | null;
}

function loadConfig(): EventConfig {
    let fromFile: Partial<EventConfig> = {};
    try {
        fromFile = JSON.parse(readFileSync(CONFIG_FILE, 'utf-8')) as Partial<EventConfig>;
    } catch {  }
    return {
        channelId:     fromFile.channelId     ?? (config.eventChannelId || null),
        mentionRoleId: fromFile.mentionRoleId ?? (config.eventMentionRoleId || null),
    };
}

let cfg: EventConfig = loadConfig();

export function getEventConfig(): EventConfig {
    return { ...cfg };
}

export function setEventConfig(patch: Partial<EventConfig>): EventConfig {
    cfg = { ...cfg, ...patch };
    try {
        mkdirSync(DATA_DIR, { recursive: true });
        writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2));
    } catch (e: any) {
        console.error('[events] Failed to save config:', e?.message);
    }
    return { ...cfg };
}

export type EventKind = 'created' | 'updated' | 'cancelled' | 'deleted' | 'reminder' | 'detail';

const KIND_META: Record<EventKind, { emoji: string; color: number }> = {
    created:   { emoji: '📅', color: 0x3ddc84 },
    updated:   { emoji: '✏️', color: 0x4189e5 },
    cancelled: { emoji: '🚫', color: 0xff5050 },
    deleted:   { emoji: '🗑️', color: 0xff5050 },
    reminder:  { emoji: '⏰', color: 0xfbbf24 },
    detail:    { emoji: '📅', color: 0x4189e5 },
};

export function buildEventEmbed(event: any, kind: EventKind, by?: string): EmbedBuilder {
    const meta = KIND_META[kind] ?? KIND_META.created;
    const full = kind === 'created' || kind === 'updated' || kind === 'detail';

    const embed = new EmbedBuilder()
        .setAuthor({ name: `${meta.emoji} ${t('event.kind.' + kind)}` })
        .setTitle(event?.title ? String(event.title).slice(0, 240) : t('event.untitled'))
        .setColor(meta.color)
        .setTimestamp();

    const lines: string[] = [];

    if (kind === 'reminder' && event?.minutesUntil != null) {
        lines.push(`⏰ ${t('event.startsIn', { min: event.minutesUntil })}`);
        lines.push('');
    }

    if (full && event?.description) {
        const desc = String(event.description).trim().slice(0, 400);
        if (desc) lines.push(`> ${desc.replace(/\n+/g, '\n> ')}`);
    }

    if (event?.startDate) {
        let when = `🗓️ **${t('event.label.date')}:** ${event.startDate}`;
        if (event?.endDate) when += ` → ${event.endDate}`;
        lines.push(when);
    }
    if (event?.location) lines.push(`📍 **${t('event.label.location')}:** ${event.location}`);

    const tags: string[] = [];
    if (event?.type) tags.push(t('event.type.' + event.type));
    if (event?.priority && event.priority !== 'normal') tags.push(t('event.priority.' + event.priority));
    if (tags.length) lines.push(`🏷️ ${tags.join('  ·  ')}`);

    if (full) {
        if (event?.maxParticipants && Number(event.maxParticipants) > 0) {
            lines.push(`👥 **${t('event.label.capacity')}:** ${t('event.label.capacityValue', { n: event.maxParticipants })}`);
        }
        if (event?.recurrence && event.recurrence !== 'none') {
            lines.push(`🔁 **${t('event.label.recurrence')}:** ${t('event.recurrence.' + event.recurrence)}`);
        }
        if (event?.assignedTo) lines.push(`👤 **${t('event.label.assignee')}:** ${event.assignedTo}`);
    }

    if (kind === 'detail' && event?.status) {
        lines.push(`📌 **${t('event.label.status')}:** ${t('event.status.' + event.status)}`);
    }

    embed.setDescription(lines.join('\n').trim() || '—');

    const footerBits: string[] = [];
    if (event?.id != null) footerBits.push(t('event.footer.id', { id: event.id }));
    const author = by || event?.createdBy;
    if (author) footerBits.push(t('event.footer.by', { by: author }));
    embed.setFooter({ text: footerBits.join('  ·  ') || 'tw-adminmenu' });

    return embed;
}

export async function getStaffDiscordIds(): Promise<string[]> {
    try {
        const res = await bridge.call('user.non-actions:staff.list', { page: 1, limit: 999 });
        const staff = Array.isArray(res?.staff) ? res.staff : Array.isArray(res) ? res : [];
        const ids = new Set<string>();
        for (const s of staff) {
            const raw = s?.identifiers?.discord;
            if (!raw) continue;
            const id = String(raw).replace(/^discord:/i, '').trim();
            if (/^\d{5,}$/.test(id)) ids.add(id);
        }
        return [...ids];
    } catch (e: any) {
        console.error('[events] staff.list fetch failed:', e?.message || e);
        return [];
    }
}

export async function announceEvent(client: Client, event: any, kind: EventKind, by?: string): Promise<void> {
    const embed = buildEventEmbed(event, kind, by);
    const conf = getEventConfig();

    if (conf.channelId) {
        try {
            const channel = await client.channels.fetch(conf.channelId).catch(() => null);
            if (channel && channel.isSendable()) {
                await channel.send({
                    content: conf.mentionRoleId ? `<@&${conf.mentionRoleId}>` : undefined,
                    embeds: [embed],
                    allowedMentions: { roles: conf.mentionRoleId ? [conf.mentionRoleId] : [] },
                });
            } else {
                console.warn(`[events] channel ${conf.channelId} not sendable — skipping post`);
            }
        } catch (e: any) {
            console.error('[events] channel post failed:', e?.message || e);
        }
    }

    if (config.eventDmStaff) {
        const ids = await getStaffDiscordIds();
        let ok = 0, fail = 0;
        for (const id of ids) {
            try {
                const user = await client.users.fetch(id);
                await user.send({ embeds: [embed] });
                ok++;
            } catch {
                fail++;
            }
        }
        console.log(`[events] ${kind} → DM ${ok} ok / ${fail} fail of ${ids.length} staff`);
    }
}

export function registerEventSubscriptions(client: Client): void {
    const sub = (method: string, kind: EventKind) => {
        bridge.on(method, (p: any) => {
            void announceEvent(client, p?.event ?? p, kind, p?.by);
        });
    };
    sub('event.created',   'created');
    sub('event.updated',   'updated');
    sub('event.cancelled', 'cancelled');
    sub('event.deleted',   'deleted');
    sub('event.reminder',  'reminder');
    console.log('[events] Subscribed to event.* notifications');
}
