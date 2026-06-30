import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { t } from '../../i18n/index.js';

export function buildTeamActions(teamId: string | number): ActionRowBuilder<ButtonBuilder>[] {
    const id = String(teamId);
    const row1 = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`tmmodal:giveitem:${id}`).setLabel(t('team.btnGiveItem')).setEmoji('🎁').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`tmmodal:givemoney:${id}`).setLabel(t('team.btnGiveMoney')).setEmoji('💰').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`tmmodal:setjob:${id}`).setLabel(t('team.btnSetJob')).setEmoji('💼').setStyle(ButtonStyle.Secondary),
    );
    const row2 = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`tmmodal:kick:${id}`).setLabel(t('team.btnKickAll')).setEmoji('👢').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`tmmodal:ban:${id}`).setLabel(t('team.btnBanAll')).setEmoji('🔨').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`tmaction:resetinv:${id}`).setLabel(t('team.btnResetInv')).setEmoji('🗑️').setStyle(ButtonStyle.Danger),
    );
    return [row1, row2];
}

function fmtDuration(sec: number): string {
    if (!sec || sec < 60) return `${sec || 0}s`;
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
}

function teamAge(createdAt: string): string {
    if (!createdAt) return '—';
    const created = new Date(createdAt.replace(' ', 'T')).getTime();
    if (isNaN(created)) return createdAt;
    const diff = Date.now() - created;
    const days = Math.floor(diff / 86400000);
    if (days < 1) return t('team.ageToday');
    if (days < 30) return t('team.ageDays', { count: days });
    if (days < 365) return t('team.ageMonths', { count: Math.floor(days / 30) });
    return t('team.ageYears', { count: Math.floor(days / 365) });
}

export const teamInfoCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('teaminfo')
        .setDescription('Show full team details, stats and members')
        .addStringOption(o => o.setName('team').setDescription('Team name or ID').setRequired(true)) as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();

        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [
                new EmbedBuilder().setColor(0xfbbf24).setTitle(t('common.notConnectedTitle')).setDescription(t('common.notConnected')),
            ] });
            return;
        }

        const teamQuery = interaction.options.getString('team', true);

        try {
            const listRes = await bridge.call('user.non-actions:teams.list', {
                filters: { search: teamQuery, status: 'active' },
                page: 1,
                perPage: 50,
            });
            const teams = listRes?.rows ?? listRes?.teams ?? [];
            const summary = teams.find((tm: any) =>
                tm.name?.toLowerCase() === teamQuery.toLowerCase() ||
                String(tm.id) === teamQuery ||
                String(tm.displayId) === teamQuery
            ) ?? teams[0];

            if (!summary) {
                await interaction.editReply(t('team.notFound', { query: teamQuery }));
                return;
            }

            const [detailRes, membersRes] = await Promise.all([
                bridge.call('user.non-actions:teams.detail', { id: Number(summary.id) }).catch(() => null),
                bridge.call('user.non-actions:teams.members', { id: Number(summary.id) }),
            ]);

            const team = detailRes ?? summary;
            const members = membersRes?.members ?? membersRes?.rows ?? [];

            const onlineMembers = members.filter((m: any) => m.online);
            const totalPlaytime = members.reduce((s: number, m: any) => s + (m.playtimeSec || 0), 0);
            const avgPlaytime = members.length ? Math.floor(totalPlaytime / members.length) : 0;

            const jobCounts: Record<string, number> = {};
            for (const m of members) {
                const job = m.job || t('team.unemployed');
                jobCounts[job] = (jobCounts[job] || 0) + 1;
            }
            const topJobs = Object.entries(jobCounts)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 5)
                .map(([job, n]) => `${job} (${n})`)
                .join(', ');

            const color = team.color ? parseInt(team.color.replace('#', ''), 16) : 0x4189e5;

            const embed = new EmbedBuilder()
                .setTitle(`${team.name}${team.displayId ? ` · #${team.displayId}` : ''}`)
                .setColor(color);

            if (team.description) embed.setDescription(team.description);

            embed.addFields(
                { name: t('team.fieldMembers'), value: `${team.memberCount ?? members.length}`, inline: true },
                { name: t('team.fieldOnline'), value: `${onlineMembers.length}`, inline: true },
                { name: t('team.fieldStatus'), value: team.status ?? 'active', inline: true },
                { name: t('team.fieldTotalPlaytime'), value: fmtDuration(totalPlaytime), inline: true },
                { name: t('team.fieldAvgPlaytime'), value: fmtDuration(avgPlaytime), inline: true },
                { name: t('team.fieldCreated'), value: teamAge(team.createdAt), inline: true },
            );

            if (team.createdBy) {
                embed.addFields({ name: t('team.fieldCreatedBy'), value: team.createdBy, inline: true });
            }

            if (topJobs) {
                embed.addFields({ name: t('team.fieldTopJobs'), value: topJobs, inline: false });
            }

            if (members.length > 0) {
                const sorted = [...members].sort((a: any, b: any) => {
                    if (a.online !== b.online) return a.online ? -1 : 1;
                    return (b.playtimeSec || 0) - (a.playtimeSec || 0);
                });
                const memberLines = sorted.slice(0, 15).map((m: any) => {
                    const dot = m.online ? '🟢' : '⚫';
                    const job = m.job ? ` · ${m.job}` : '';
                    const pt = m.playtimeSec ? ` · ${fmtDuration(m.playtimeSec)}` : '';
                    return `${dot} **${m.name}**${job}${pt}`;
                });
                const extra = members.length > 15 ? `\n${t('team.andMore', { count: members.length - 15 })}` : '';
                embed.addFields({
                    name: t('team.membersHeader', { count: members.length }),
                    value: memberLines.join('\n').slice(0, 1024) + extra,
                    inline: false,
                });
            } else {
                embed.addFields({ name: t('team.membersLabel'), value: t('team.noMembers'), inline: false });
            }

            if (team.createdAt) {
                embed.setFooter({ text: team.updatedAt
                    ? t('team.footerCreatedUpdated', { created: team.createdAt, updated: team.updatedAt })
                    : t('team.footerCreated', { created: team.createdAt }) });
            }

            const rows = buildTeamActions(team.id ?? summary.id);
            await interaction.editReply({ embeds: [embed], components: rows });
        } catch (e: any) {
            await interaction.editReply(t('team.failed', { error: e?.message || e }));
        }
    },
};
