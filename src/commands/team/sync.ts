import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { runFullTeamSync } from '../../sync/team-sync.js';
import { t } from '../../i18n/index.js';

export const teamSyncCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('teamsync')
        .setDescription('Sync all teams with Discord roles') as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();

        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [
                new EmbedBuilder().setColor(0xfbbf24).setTitle(t('common.notConnectedTitle')).setDescription(t('common.notConnected')),
            ] });
            return;
        }

        try {
            const report = await runFullTeamSync();

            const embed = new EmbedBuilder()
                .setTitle(t('team.syncTitle'))
                .setColor(report.errors.length ? 0xfbbf24 : 0x22c55e);

            const summary: string[] = [];
            summary.push(t('team.syncTeams', { count: report.teamsFound }));

            if (report.rolesCreated.length) {
                summary.push(t('team.syncRolesCreated', { roles: report.rolesCreated.join(', ') }));
            }
            if (report.rolesDeleted.length) {
                summary.push(t('team.syncRolesDeleted', { roles: report.rolesDeleted.join(', ') }));
            }

            if (report.membersUpdated.length) {
                summary.push(`\n${t('team.syncRoleChanges', { count: report.membersUpdated.length })}`);
                for (const u of report.membersUpdated.slice(0, 10)) {
                    summary.push(`> ${u}`);
                }
                if (report.membersUpdated.length > 10) {
                    summary.push(`> ${t('team.andMore', { count: report.membersUpdated.length - 10 })}`);
                }
            }

            if (report.membersSkipped.length) {
                summary.push(`\n${t('team.syncSkipped', { count: report.membersSkipped.length })}`);
                for (const s of report.membersSkipped.slice(0, 5)) {
                    summary.push(`> ${s}`);
                }
            }

            if (!report.rolesCreated.length && !report.rolesDeleted.length && !report.membersUpdated.length) {
                summary.push(`\n${t('team.syncInSync')}`);
            }

            embed.setDescription(summary.join('\n'));

            if (report.errors.length) {
                embed.addFields({
                    name: t('team.syncErrors', { count: report.errors.length }),
                    value: report.errors.slice(0, 5).join('\n').slice(0, 1024),
                });
            }

            await interaction.editReply({ embeds: [embed] });
        } catch (e: any) {
            await interaction.editReply(t('team.syncFailed', { error: e?.message || e }));
        }
    },
};
