import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { t } from '../../i18n/index.js';

export const whitelistAddCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('whitelistadd')
        .setDescription('Add an identifier to the whitelist')
        .addStringOption(o => o.setName('identifier').setDescription('Identifier (e.g. discord:1234, license:abc)').setRequired(false))
        .addUserOption(o => o.setName('discord').setDescription('Discord user (auto-fills discord: identifier)').setRequired(false))
        .addStringOption(o => o.setName('name').setDescription('Display name').setRequired(false))
        .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(false)) as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();

        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [
                new EmbedBuilder().setColor(0xfbbf24).setTitle(t('common.notConnectedTitle')).setDescription(t('common.notConnected')),
            ] });
            return;
        }

        const identifierOpt = interaction.options.getString('identifier');
        const discordUser = interaction.options.getUser('discord');
        const name = interaction.options.getString('name') ?? (discordUser?.username ?? '');
        const reason = interaction.options.getString('reason') ?? '';

        let identifier = identifierOpt;
        if (!identifier && discordUser) identifier = `discord:${discordUser.id}`;

        if (!identifier) {
            await interaction.editReply(t('whitelist.provideIdentifierOrDiscord'));
            return;
        }
        if (!identifier.includes(':')) {
            await interaction.editReply(t('whitelist.invalidIdentifier'));
            return;
        }

        try {
            const res = await bridge.call('user.actions:whitelist.add', {
                identifier, name, reason,
            });

            if (!res?.success) {
                await interaction.editReply({ embeds: [
                    new EmbedBuilder().setColor(0xef4444).setTitle(t('whitelist.addFailedTitle')).setDescription(res?.error || t('whitelist.unknownError')),
                ] });
                return;
            }

            const embed = new EmbedBuilder()
                .setTitle(t('whitelist.addedTitle'))
                .setColor(0x22c55e)
                .addFields(
                    { name: t('whitelist.fieldIdentifier'), value: `\`${identifier}\``, inline: false },
                    { name: t('whitelist.fieldName'), value: name || '—', inline: true },
                );
            if (reason) embed.addFields({ name: t('common.reason'), value: reason, inline: true });
            embed.setFooter({ text: t('common.by', { user: interaction.user.tag }) }).setTimestamp();

            await interaction.editReply({ embeds: [embed] });
        } catch (e: any) {
            await interaction.editReply(t('whitelist.failed', { error: e?.message || e }));
        }
    },
};
