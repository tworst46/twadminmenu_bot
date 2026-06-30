import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { buildEventEmbed } from '../../features/events.js';
import { t } from '../../i18n/index.js';

export const eventDetailCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('event')
        .setDescription('Show event details')
        .addIntegerOption(opt =>
            opt.setName('id').setDescription('Event ID').setRequired(true).setMinValue(1)) as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();
        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.notConnectedTitle')).setColor(0xff5050).setDescription(t('common.notConnected')).setTimestamp()] });
            return;
        }

        const id = interaction.options.getInteger('id', true);

        try {
            const ev = await bridge.call('user.non-actions:events.detail', { id });
            if (!ev || !ev.id) {
                await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('event.detail.notFoundTitle')).setColor(0xff5050).setDescription(t('event.detail.notFound', { id })).setTimestamp()] });
                return;
            }
            await interaction.editReply({ embeds: [buildEventEmbed(ev, 'detail')] });
        } catch (e: any) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.error')).setColor(0xff5050).setDescription(e?.message || String(e)).setTimestamp()] });
        }
    },
};
