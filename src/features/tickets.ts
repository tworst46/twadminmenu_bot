
import {
    EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
    type Client, type MessageActionRowComponentBuilder,
} from 'discord.js';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { config } from '../config.js';
import * as bridge from '../bridge/agent-client.js';
import { t } from '../i18n/index.js';

const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../data');
const CONFIG_FILE = join(DATA_DIR, 'ticket-config.json');

export interface TicketConfig {
    channelId: string | null;
    mentionRoleId: string | null;
    viewerRoleId: string | null;
}

function loadConfig(): TicketConfig {
    let fromFile: Partial<TicketConfig> = {};
    try {
        fromFile = JSON.parse(readFileSync(CONFIG_FILE, 'utf-8')) as Partial<TicketConfig>;
    } catch {  }
    return {
        channelId:     fromFile.channelId     ?? (config.ticketChannelId || null),
        mentionRoleId: fromFile.mentionRoleId ?? (config.ticketMentionRoleId || null),
        viewerRoleId:  fromFile.viewerRoleId  ?? (config.ticketViewerRoleId || null),
    };
}

let cfg: TicketConfig = loadConfig();

export function getTicketConfig(): TicketConfig {
    return { ...cfg };
}

export function setTicketConfig(patch: Partial<TicketConfig>): TicketConfig {
    cfg = { ...cfg, ...patch };
    try {
        mkdirSync(DATA_DIR, { recursive: true });
        writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2));
    } catch (e: any) {
        console.error('[tickets] Failed to save config:', e?.message);
    }
    return { ...cfg };
}

export interface TicketClosedPayload {
    id?: number | string;
    status?: string;
    priority?: string;
    category?: string;
    subject?: string;
    playerName?: string;
    citizenId?: string;
    assignedTo?: string;
    closedBy?: string;
    actorName?: string;
    actorId?: string;
    openerDiscordId?: string;
    actorDiscordId?: string;
    messageCount?: number;
    createdAt?: string;
    closedAt?: string;
    action?: string;
}

function statusColor(status?: string): number {
    if (status === 'resolved') return 0x2ecc71;
    if (status === 'closed')   return 0x95a5a6;
    return 0x3498db;
}

function title(p: TicketClosedPayload): string {
    const id = String(p.id ?? '?');
    switch (p.action) {
        case 'resolved':   return t('ticket.log.titleResolved', { id });
        case 'closed':     return t('ticket.log.titleClosed', { id });
        case 'bulk_close': return t('ticket.log.titleBulk', { id });
        default:           return t('ticket.log.titleGeneric', { id, status: p.status ?? '-' });
    }
}

function person(name?: string, id?: string): string {
    const n = (name && name.trim()) ? name.trim() : '—';
    if (id && id.trim()) return `${n}\n\`${id.trim()}\``;
    return n;
}

function personOrMention(discordId: string | undefined, name?: string, subLine?: string): string {
    if (discordId && /^\d+$/.test(discordId)) {
        return subLine && subLine.trim() ? `<@${discordId}>\n\`${subLine.trim()}\`` : `<@${discordId}>`;
    }
    return person(name, subLine);
}

export function buildTicketEmbed(p: TicketClosedPayload): EmbedBuilder {
    const embed = new EmbedBuilder()
        .setColor(statusColor(p.status))
        .setTitle(title(p))
        .setFooter({ text: t('ticket.log.footer') })
        .setTimestamp(new Date());

    embed.addFields(
        { name: t('ticket.log.fTicket'),   value: `#${String(p.id ?? '?')}`, inline: true },
        { name: t('ticket.log.fStatus'),   value: p.status   || '-', inline: true },
        { name: t('ticket.log.fPriority'), value: p.priority || '-', inline: true },

        { name: t('ticket.log.fOpenedBy'), value: personOrMention(p.openerDiscordId, p.playerName, p.citizenId), inline: true },
        { name: t('ticket.log.fActionBy'), value: personOrMention(p.actorDiscordId, p.actorName, p.actorId),    inline: true },
        { name: t('ticket.log.fAssigned'), value: (p.assignedTo && p.assignedTo.trim()) || '—', inline: true },

        { name: t('ticket.log.fCategory'), value: p.category || '-', inline: true },
        { name: t('ticket.log.fMessages'), value: String(p.messageCount ?? 0), inline: true },
        { name: t('ticket.log.fClosedBy'), value: (p.closedBy && p.closedBy.trim()) || '—', inline: true },
    );

    if (p.createdAt) embed.addFields({ name: t('ticket.log.fCreated'), value: p.createdAt, inline: true });
    if (p.closedAt)  embed.addFields({ name: t('ticket.log.fClosed'),  value: p.closedAt,  inline: true });
    if (p.subject && p.subject.trim()) {
        embed.addFields({ name: t('ticket.log.fSubject'), value: p.subject.trim().slice(0, 1024), inline: false });
    }
    return embed;
}

export async function announceTicketClosed(client: Client, p: TicketClosedPayload): Promise<void> {
    const conf = getTicketConfig();
    if (!conf.channelId) return;

    let channel;
    try {
        channel = await client.channels.fetch(conf.channelId).catch(() => null);
    } catch { channel = null; }
    if (!channel || !channel.isSendable()) {
        console.warn(`[tickets] channel ${conf.channelId} not sendable — skipping post`);
        return;
    }

    const embed = buildTicketEmbed(p);

    const components: ActionRowBuilder<MessageActionRowComponentBuilder>[] = [];
    if (p.id !== undefined && p.id !== null) {
        components.push(
            new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(
                new ButtonBuilder()
                    .setStyle(ButtonStyle.Primary)
                    .setCustomId(`transcript:view:${p.id}`)
                    .setLabel(t('ticket.log.viewButton')),
            ),
        );
    }

    try {
        await channel.send({
            content: conf.mentionRoleId ? `<@&${conf.mentionRoleId}>` : undefined,
            embeds: [embed],
            components,
        });
    } catch (e: any) {
        console.error('[tickets] channel post failed:', e?.message || e);
    }
}

export function registerTicketSubscriptions(client: Client): void {
    bridge.on('ticket.closed', (p: any) => {
        void announceTicketClosed(client, (p ?? {}) as TicketClosedPayload);
    });
    console.log('[tickets] Subscribed to ticket.closed notifications');
}
