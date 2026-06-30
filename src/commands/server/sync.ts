import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { runFullSync, getRoleMapping } from '../../sync/role-sync.js';
import { t } from '../../i18n/index.js';

export const syncCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('sync')
        .setDescription('Sync game roles and staff with Discord') as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();

        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.notConnectedTitle')).setColor(0xff5050).setDescription(t('sync.notConnected')).setTimestamp()] });
            return;
        }

        try {
            const report = await runFullSync();

            const sections: string[] = [];

            if (report.rolesCreated.length > 0) {
                sections.push(`${t('sync.section.rolesCreated', { count: report.rolesCreated.length })}\n${report.rolesCreated.map(r => `+ ${r}`).join('\n')}`);
            }
            if (report.rolesDeleted.length > 0) {
                sections.push(`${t('sync.section.rolesDeleted', { count: report.rolesDeleted.length })}\n${report.rolesDeleted.map(r => `- ${r}`).join('\n')}`);
            }
            if (report.membersUpdated.length > 0) {
                sections.push(`${t('sync.section.membersUpdated', { count: report.membersUpdated.length })}\n${report.membersUpdated.map(m => `• ${m}`).join('\n')}`);
            }
            if (report.membersSkipped.length > 0) {
                sections.push(`${t('sync.section.membersSkipped', { count: report.membersSkipped.length })}\n${report.membersSkipped.map(m => `• ${m}`).join('\n')}`);
            }
            if (report.errors.length > 0) {
                sections.push(`${t('sync.section.errors', { count: report.errors.length })}\n${report.errors.map(e => `• ${e}`).join('\n')}`);
            }

            const noChanges = report.rolesCreated.length === 0
                && report.rolesDeleted.length === 0
                && report.membersUpdated.length === 0
                && report.errors.length === 0;

            const mapping = getRoleMapping();
            const mappingLines = [...mapping.entries()].map(([game, dId]) => {
                const dRole = interaction.guild?.roles.cache.get(dId);
                return `\`${game}\` → ${dRole ? dRole.name : t('sync.deletedRole', { id: dId })}`;
            });

            if (mappingLines.length > 0) {
                sections.push(`${t('sync.section.roleMapping', { count: mappingLines.length })}\n${mappingLines.join('\n')}`);
            }

            const desc = noChanges && report.errors.length === 0
                ? t('sync.noChanges')
                : sections.join('\n\n');

            const color = report.errors.length > 0 ? 0xffce66
                : noChanges ? 0x4189e5
                : 0x3ddc84;

            const embed = new EmbedBuilder()
                .setTitle(t('sync.completeTitle'))
                .setColor(color)
                .setDescription(desc.slice(0, 4000))
                .setFooter({ text: t('common.by', { user: interaction.user.tag }) })
                .setTimestamp();

            await interaction.editReply({ embeds: [embed] });
        } catch (e: any) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('sync.failedTitle')).setColor(0xff5050).setDescription(e?.message || String(e)).setTimestamp()] });
        }
    },
};
