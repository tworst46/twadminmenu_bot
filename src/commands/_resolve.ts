import { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import * as bridge from '../bridge/agent-client.js';
import { t } from '../i18n/index.js';

export interface PlayerInfo {
    citizenId: string;
    name: string;
    serverId: string | number | null;
    online: boolean;
    job: string | null;
    gang: string | null;
    cash: number;
    bank: number;
    blackmoney: number;
    ping: number | null;
    playtime: string | null;
    warns: number;
    vehicles: number;
    dob: string | null;
    gender: string | null;
    nationality: string | null;
    phone: string | null;
    identifiers: string[];
}

export async function resolvePlayer(query: string): Promise<string | null> {
    try {
        const snap = await bridge.call('user.non-actions:monitor.snapshot', {});
        const players = Array.isArray(snap?.players) ? snap.players : [];
        const q = query.toLowerCase();
        const match = players.find((p: any) =>
            String(p.citizenid || '').toLowerCase() === q ||
            String(p.name || '').toLowerCase().includes(q) ||
            String(p.id) === q
        );
        return match?.citizenid || null;
    } catch {
        return query;
    }
}

export async function fetchPlayerInfo(citizenId: string): Promise<PlayerInfo | null> {
    try {
        const ov = await bridge.call('user.non-actions:player.detail.overview', { citizenId });
        if (!ov) return null;

        const id = ov.identity ?? {};
        const eco = ov.economy ?? {};
        const stats = ov.stats ?? {};
        const counts = ov.counts ?? {};

        const playtimeSec = stats.playtimeSec ?? 0;
        let playtime: string | null = null;
        if (playtimeSec > 0) {
            const h = Math.floor(playtimeSec / 3600);
            const m = Math.floor((playtimeSec % 3600) / 60);
            playtime = h > 0 ? `${h}h ${m}m` : `${m}m`;
        }

        const identifiers = Array.isArray(ov.identifiers)
            ? ov.identifiers.map((it: any) => {
                if (typeof it === 'string') return it;
                if (it?.kind && it?.value) return `${it.kind}:${it.value}`;
                return String(it ?? '');
            }).filter(Boolean)
            : [];

        return {
            citizenId: ov.citizenid || citizenId,
            name: id.fullName || `${id.firstName ?? ''} ${id.lastName ?? ''}`.trim() || ov.citizenid || citizenId,
            serverId: ov.serverId ?? null,
            online: !!ov.online,
            job: id.jobLabel ? `${id.jobLabel}${id.jobGrade != null ? ' (' + id.jobGrade + ')' : ''}` : null,
            gang: id.gangLabel && id.gangLabel !== 'None' ? id.gangLabel : null,
            cash: Number(eco.cash ?? 0),
            bank: Number(eco.bank ?? 0),
            blackmoney: Number(eco.blackmoney ?? 0),
            ping: stats.ping ?? null,
            playtime,
            warns: counts.warns ?? 0,
            vehicles: counts.vehicles ?? 0,
            dob: id.dob ?? null,
            gender: id.gender ?? null,
            nationality: id.nationality ?? null,
            phone: id.phone ?? null,
            identifiers,
        };
    } catch {
        return null;
    }
}

function fmt$(n: number): string {
    return '$' + n.toLocaleString('en-US');
}

export function buildPlayerEmbed(info: PlayerInfo): EmbedBuilder {
    const status = info.online ? t('player.statusOnline') : t('player.statusOffline');
    const statusColor = info.online ? 0x3ddc84 : 0x808080;

    const embed = new EmbedBuilder()
        .setTitle(`${info.name}`)
        .setColor(statusColor)
        .setTimestamp();

    let identityBlock = `**${t('player.citizenId')}:** \`${info.citizenId}\`\n**${t('player.status')}:** ${status}`;
    if (info.serverId != null) identityBlock += `  •  **${t('player.serverId')}:** ${info.serverId}`;
    if (info.ping != null && info.online) identityBlock += `  •  **${t('player.ping')}:** ${info.ping}ms`;
    identityBlock += '\n';
    if (info.job) identityBlock += `**${t('player.job')}:** ${info.job}`;
    if (info.gang) identityBlock += `  •  **${t('player.gang')}:** ${info.gang}`;
    if (info.job || info.gang) identityBlock += '\n';

    embed.setDescription(identityBlock);

    embed.addFields({
        name: t('player.economy'),
        value: `\`\`\`\n${t('player.cash')}        ${fmt$(info.cash)}\n${t('player.bank')}        ${fmt$(info.bank)}\n${t('player.blackMoney')} ${fmt$(info.blackmoney)}\n\`\`\``,
        inline: false,
    });

    const statsLines: string[] = [];
    if (info.playtime) statsLines.push(`**${t('player.playtime')}:** ${info.playtime}`);
    statsLines.push(`**${t('player.vehicles')}:** ${info.vehicles}`);
    statsLines.push(`**${t('player.warns')}:** ${info.warns}`);
    embed.addFields({ name: t('player.stats'), value: statsLines.join('  •  '), inline: false });

    const personalLines: string[] = [];
    if (info.dob) personalLines.push(`**${t('player.dob')}:** ${info.dob}`);
    if (info.gender) personalLines.push(`**${t('player.gender')}:** ${info.gender}`);
    if (info.nationality) personalLines.push(`**${t('player.nationality')}:** ${info.nationality}`);
    if (info.phone) personalLines.push(`**${t('player.phone')}:** ${info.phone}`);
    if (personalLines.length > 0) {
        embed.addFields({ name: t('player.personal'), value: personalLines.join('  •  '), inline: false });
    }

    if (info.identifiers.length > 0) {
        const idText = info.identifiers.map(i => `\`${i}\``).join('\n');
        embed.addFields({ name: t('player.identifiers'), value: idText, inline: false });
    }

    embed.setFooter({ text: 'tw-adminmenu' });

    return embed;
}

export function buildPlayerActions(citizenId: string): ActionRowBuilder<ButtonBuilder>[] {
    const row1 = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`paction:kick:${citizenId}`).setLabel(t('player.btn.kick')).setEmoji('👢').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`paction:warn:${citizenId}`).setLabel(t('player.btn.warn')).setEmoji('⚠️').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`paction:jail:${citizenId}`).setLabel(t('player.btn.jail')).setEmoji('🔒').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`paction:ban:${citizenId}`).setLabel(t('player.btn.ban')).setEmoji('🔨').setStyle(ButtonStyle.Danger),
    );

    const row2 = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`paction:heal:${citizenId}`).setLabel(t('player.btn.heal')).setEmoji('💚').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`paction:revive:${citizenId}`).setLabel(t('player.btn.revive')).setEmoji('💚').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`paction:freeze:${citizenId}`).setLabel(t('player.btn.freeze')).setEmoji('🧊').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`paction:kill:${citizenId}`).setLabel(t('player.btn.kill')).setEmoji('💀').setStyle(ButtonStyle.Danger),
    );

    const row3 = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`paction:giveitem:${citizenId}`).setLabel(t('player.btn.giveItem')).setEmoji('🎁').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`paction:givemoney:${citizenId}`).setLabel(t('player.btn.giveMoney')).setEmoji('💰').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`paction:setjob:${citizenId}`).setLabel(t('player.btn.setJob')).setEmoji('💼').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`paction:spawnvehicle:${citizenId}`).setLabel(t('player.btn.spawnVehicle')).setEmoji('🚗').setStyle(ButtonStyle.Secondary),
    );

    return [row1, row2, row3];
}

export function playerSummaryLine(info: PlayerInfo): string {
    const status = info.online ? '🟢' : '🔴';
    const parts = [`${status} **${info.name}**`, `\`${info.citizenId}\``];
    if (info.job) parts.push(info.job);
    parts.push(t('player.summaryMoney', { cash: fmt$(info.cash), bank: fmt$(info.bank) }));
    return parts.join(' — ');
}
