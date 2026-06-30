import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, ChannelType } from 'discord.js';
import type { BotCommand } from '../index.js';
import { getTicketConfig, setTicketConfig, type TicketConfig } from '../../features/tickets.js';
import { t } from '../../i18n/index.js';

function describeConf(conf: TicketConfig): string {
    const lines = [t('ticket.channel.lineChannel', { channel: conf.channelId! })];
    if (conf.mentionRoleId) lines.push(t('ticket.channel.lineMention', { role: conf.mentionRoleId }));
    lines.push(conf.viewerRoleId
        ? t('ticket.channel.lineViewer', { role: conf.viewerRoleId })
        : t('ticket.channel.lineViewerAny'));
    return lines.join('\n');
}

export const ticketChannelCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('ticket-channel')
        .setDescription('Manage the ticket-log channel (transcript posts on close/resolve)')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addSubcommand(sc =>
            sc.setName('set')
                .setDescription('Set the ticket-log channel (and optional mention role)')
                .addChannelOption(o =>
                    o.setName('channel').setDescription('Channel for ticket logs')
                        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
                        .setRequired(true))
                .addRoleOption(o =>
                    o.setName('mention_role').setDescription('Role to mention on each ticket log (optional)').setRequired(false))
                .addRoleOption(o =>
                    o.setName('viewer_role').setDescription('Only this role (or admins) can view transcripts (optional)').setRequired(false)))
        .addSubcommand(sc => sc.setName('show').setDescription('Show the current setting'))
        .addSubcommand(sc => sc.setName('off').setDescription('Turn off ticket-log posts')) as SlashCommandBuilder,

    async execute(interaction) {
        const sub = interaction.options.getSubcommand();

        if (sub === 'set') {
            const channel = interaction.options.getChannel('channel', true);
            const role = interaction.options.getRole('mention_role');
            const viewer = interaction.options.getRole('viewer_role');
            const conf = setTicketConfig({
                channelId:     channel.id,
                mentionRoleId: role?.id ?? null,
                viewerRoleId:  viewer?.id ?? null,
            });
            await interaction.reply({
                ephemeral: true,
                embeds: [new EmbedBuilder()
                    .setColor(0x3ddc84)
                    .setTitle(t('ticket.channel.setTitle'))
                    .setDescription(describeConf(conf))],
            });
            return;
        }

        if (sub === 'off') {
            setTicketConfig({ channelId: null, mentionRoleId: null, viewerRoleId: null });
            await interaction.reply({
                ephemeral: true,
                embeds: [new EmbedBuilder()
                    .setColor(0xfbbf24)
                    .setTitle(t('ticket.channel.offTitle'))
                    .setDescription(t('ticket.channel.offDesc'))],
            });
            return;
        }

        const conf = getTicketConfig();
        await interaction.reply({
            ephemeral: true,
            embeds: [new EmbedBuilder()
                .setColor(0x4189e5)
                .setTitle(t('ticket.channel.showTitle'))
                .setDescription(conf.channelId ? describeConf(conf) : t('ticket.channel.showNotSet'))],
        });
    },
};
