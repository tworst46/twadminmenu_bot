import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, ChannelType } from 'discord.js';
import type { BotCommand } from '../index.js';
import { getEventConfig, setEventConfig } from '../../features/events.js';
import { t } from '../../i18n/index.js';

export const eventChannelCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('event-channel')
        .setDescription('Manage the event announcement channel')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addSubcommand(sc =>
            sc.setName('set')
                .setDescription('Set the announcement channel (and optional mention role)')
                .addChannelOption(o =>
                    o.setName('channel').setDescription('Channel for event announcements')
                        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
                        .setRequired(true))
                .addRoleOption(o =>
                    o.setName('mention_role').setDescription('Role to mention in announcements (optional)').setRequired(false)))
        .addSubcommand(sc => sc.setName('show').setDescription('Show the current setting'))
        .addSubcommand(sc => sc.setName('off').setDescription('Turn off channel announcements')) as SlashCommandBuilder,

    async execute(interaction) {
        const sub = interaction.options.getSubcommand();

        if (sub === 'set') {
            const channel = interaction.options.getChannel('channel', true);
            const role = interaction.options.getRole('mention_role');
            const conf = setEventConfig({ channelId: channel.id, mentionRoleId: role?.id ?? null });
            await interaction.reply({
                ephemeral: true,
                embeds: [new EmbedBuilder()
                    .setColor(0x3ddc84)
                    .setTitle(t('event.channel.setTitle'))
                    .setDescription(conf.mentionRoleId
                        ? t('event.channel.setDescRole', { channel: conf.channelId!, role: conf.mentionRoleId })
                        : t('event.channel.setDesc', { channel: conf.channelId! }))],
            });
            return;
        }

        if (sub === 'off') {
            setEventConfig({ channelId: null, mentionRoleId: null });
            await interaction.reply({
                ephemeral: true,
                embeds: [new EmbedBuilder()
                    .setColor(0xfbbf24)
                    .setTitle(t('event.channel.offTitle'))
                    .setDescription(t('event.channel.offDesc'))],
            });
            return;
        }

        const conf = getEventConfig();
        await interaction.reply({
            ephemeral: true,
            embeds: [new EmbedBuilder()
                .setColor(0x4189e5)
                .setTitle(t('event.channel.showTitle'))
                .setDescription(conf.channelId
                    ? (conf.mentionRoleId
                        ? t('event.channel.setDescRole', { channel: conf.channelId, role: conf.mentionRoleId })
                        : t('event.channel.setDesc', { channel: conf.channelId }))
                    : t('event.channel.showNotSet'))],
        });
    },
};
