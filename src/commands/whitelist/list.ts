import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { t } from '../../i18n/index.js';

export const whitelistListCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('whitelist')
        .setDescription('Show whitelist entries and current mode')
        .addStringOption(o => o.setName('status').setDescription('Filter by status').setRequired(false)
            .addChoices(
                { name: 'All', value: 'all' },
                { name: 'Active', value: 'active' },
                { name: 'Inactive', value: 'inactive' },
            ))
        .addStringOption(o => o.setName('search').setDescription('Search identifier or name').setRequired(false)) as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();

        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [
                new EmbedBuilder().setColor(0xfbbf24).setTitle(t('common.notConnectedTitle')).setDescription(t('common.notConnected')),
            ] });
            return;
        }

        const status = interaction.options.getString('status') ?? 'all';
        const search = interaction.options.getString('search') ?? '';

        try {
            const [modeRes, statsRes, listRes] = await Promise.all([
                bridge.call('user.non-actions:whitelist.mode', {}).catch(() => null),
                bridge.call('user.non-actions:whitelist.stats', {}).catch(() => null),
                bridge.call('user.non-actions:whitelist.list', {
                    status, search, limit: 25, offset: 0,
                }),
            ]);

            const rows = listRes?.rows ?? [];
            const total = listRes?.total ?? 0;

            const embed = new EmbedBuilder()
                .setTitle(t('whitelist.listTitle'))
                .setColor(modeRes?.enabled ? 0x22c55e : 0x6b7280);

            const headerParts = [
                t('whitelist.headerMode', { mode: modeRes?.enabled ? t('whitelist.modeEnabled') : t('whitelist.modeDisabled') }),
            ];
            if (statsRes) {
                headerParts.push(
                    t('whitelist.headerTotal', { count: statsRes.total ?? 0 }),
                    t('whitelist.headerActive', { count: statsRes.active ?? 0 }),
                );
                if (statsRes.inactive !== undefined) headerParts.push(t('whitelist.headerInactive', { count: statsRes.inactive }));
            }
            embed.setDescription(headerParts.join(' · '));

            if (!rows.length) {
                embed.addFields({ name: t('whitelist.entriesLabel'), value: t('whitelist.noEntries') });
            } else {
                const lines = rows.slice(0, 20).map((w: any, i: number) => {
                    const dot = w.status === 'active' ? '🟢' : '⚫';
                    const name = w.name || t('whitelist.unnamed');
                    return `${dot} **${name}** · \`${w.identifier}\`${w.admin ? ` · ${t('whitelist.byInline', { user: w.admin })}` : ''}`;
                });
                const extra = rows.length > 20 ? `\n${t('whitelist.andMore', { count: rows.length - 20 })}` : '';
                embed.addFields({
                    name: total > rows.length
                        ? t('whitelist.entriesHeaderOf', { count: rows.length, total })
                        : t('whitelist.entriesHeader', { count: rows.length }),
                    value: lines.join('\n').slice(0, 1024) + extra,
                });
            }

            embed.setFooter({ text: t('whitelist.listFooter') });
            await interaction.editReply({ embeds: [embed] });
        } catch (e: any) {
            await interaction.editReply(t('whitelist.failed', { error: e?.message || e }));
        }
    },
};
