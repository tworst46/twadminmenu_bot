import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { t } from '../../i18n/index.js';

const TYPE_EMOJI: Record<string, string> = {
    racing: '🏁', tournament: '🏆', community: '🤝', roleplay: '🎭', training: '🎓', maintenance: '🔧',
};

export const eventsListCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('events')
        .setDescription('List scheduled events')
        .addStringOption(opt =>
            opt.setName('status')
                .setDescription('Status filter (default: upcoming)')
                .addChoices(
                    { name: 'Upcoming',  value: 'upcoming' },
                    { name: 'Active',    value: 'active' },
                    { name: 'Completed', value: 'completed' },
                    { name: 'Cancelled', value: 'cancelled' },
                )
                .setRequired(false)) as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();
        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.notConnectedTitle')).setColor(0xff5050).setDescription(t('common.notConnected')).setTimestamp()] });
            return;
        }

        const status = interaction.options.getString('status') || 'upcoming';

        try {
            const res = await bridge.call('user.non-actions:events.list', { status, limit: 25 });
            const rows = Array.isArray(res?.rows) ? res.rows : Array.isArray(res) ? res : [];

            if (rows.length === 0) {
                await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('event.list.emptyTitle')).setColor(0x808080).setDescription(t('event.list.empty', { status })).setTimestamp()] });
                return;
            }

            const shown = rows.slice(0, 15);
            const blocks = shown.map((e: any) => {
                const emoji = TYPE_EMOJI[e.type] ?? '📌';
                const loc = e.location ? `  ·  📍 ${e.location}` : '';
                return `${emoji} **#${e.id} — ${e.title}**\n🗓️ ${e.startDate ?? '?'}${loc}`;
            });
            let body = blocks.join('\n\n');
            if (rows.length > shown.length) {
                body += `\n\n${t('event.list.more', { n: rows.length - shown.length })}`;
            }

            const embed = new EmbedBuilder()
                .setTitle(t('event.list.title', { status: t('event.status.' + status) }))
                .setColor(0x4189e5)
                .setTimestamp()
                .setDescription(body)
                .setFooter({ text: t('event.list.footer', { n: rows.length }) });

            await interaction.editReply({ embeds: [embed] });
        } catch (e: any) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.error')).setColor(0xff5050).setDescription(e?.message || String(e)).setTimestamp()] });
        }
    },
};
