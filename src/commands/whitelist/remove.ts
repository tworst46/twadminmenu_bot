import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { t } from '../../i18n/index.js';

export const whitelistRemoveCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('whitelistremove')
        .setDescription('Remove an entry from the whitelist')
        .addStringOption(o => o.setName('identifier').setDescription('Identifier to remove').setRequired(false))
        .addUserOption(o => o.setName('discord').setDescription('Discord user to remove').setRequired(false))
        .addIntegerOption(o => o.setName('id').setDescription('Whitelist entry ID').setRequired(false)) as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();

        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [
                new EmbedBuilder().setColor(0xfbbf24).setTitle(t('common.notConnectedTitle')).setDescription(t('common.notConnected')),
            ] });
            return;
        }

        const directId = interaction.options.getInteger('id');
        const identifierOpt = interaction.options.getString('identifier');
        const discordUser = interaction.options.getUser('discord');

        let targetId: number | null = directId;
        let targetIdentifier: string | null = identifierOpt;
        if (!targetIdentifier && discordUser) targetIdentifier = `discord:${discordUser.id}`;

        try {
            if (!targetId && targetIdentifier) {
                const listRes = await bridge.call('user.non-actions:whitelist.list', {
                    search: targetIdentifier, status: 'all', limit: 50, offset: 0,
                });
                const rows = listRes?.rows ?? [];
                const match = rows.find((r: any) => r.identifier === targetIdentifier);
                if (!match) {
                    await interaction.editReply(t('whitelist.noEntryFound', { identifier: targetIdentifier }));
                    return;
                }
                targetId = Number(match.id);
            }

            if (!targetId) {
                await interaction.editReply(t('whitelist.provideTarget'));
                return;
            }

            const res = await bridge.call('user.actions:whitelist.remove', { id: targetId });
            if (!res?.success) {
                await interaction.editReply({ embeds: [
                    new EmbedBuilder().setColor(0xef4444).setTitle(t('whitelist.removeFailedTitle')).setDescription(res?.error || t('whitelist.unknownError')),
                ] });
                return;
            }

            await interaction.editReply({ embeds: [
                new EmbedBuilder()
                    .setColor(0xef4444)
                    .setTitle(t('whitelist.removedTitle'))
                    .setDescription(targetIdentifier ? `\`${targetIdentifier}\`` : t('whitelist.entryNumber', { id: targetId }))
                    .setFooter({ text: t('common.by', { user: interaction.user.tag }) })
                    .setTimestamp(),
            ] });
        } catch (e: any) {
            await interaction.editReply(t('whitelist.failed', { error: e?.message || e }));
        }
    },
};
