import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { ChatInputCommandInteraction } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { resolvePlayer } from '../_resolve.js';
import { t } from '../../i18n/index.js';

export const teamRemoveCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('teamremove')
        .setDescription('Remove a player from a team')
        .addStringOption(o => o.setName('team').setDescription('Team name or ID').setRequired(true))
        .addStringOption(o => o.setName('player').setDescription('Player name or citizen ID').setRequired(false))
        .addUserOption(o => o.setName('discord').setDescription('Discord user to remove').setRequired(false)) as SlashCommandBuilder,

    async execute(interaction: ChatInputCommandInteraction) {
        await interaction.deferReply();

        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [
                new EmbedBuilder().setColor(0xfbbf24).setTitle(t('common.notConnectedTitle')).setDescription(t('common.notConnected')),
            ] });
            return;
        }

        const teamQuery = interaction.options.getString('team', true);
        const playerQuery = interaction.options.getString('player');
        const discordUser = interaction.options.getUser('discord');

        if (!playerQuery && !discordUser) {
            await interaction.editReply(t('team.providePlayerOrDiscord'));
            return;
        }

        try {
            const listRes = await bridge.call('user.non-actions:teams.list', {
                filters: { search: teamQuery, status: 'active' },
                page: 1,
                perPage: 50,
            });
            const teams = listRes?.rows ?? listRes?.teams ?? [];
            const team = teams.find((tm: any) =>
                tm.name?.toLowerCase() === teamQuery.toLowerCase() ||
                String(tm.id) === teamQuery
            ) ?? teams[0];

            if (!team) {
                await interaction.editReply(t('team.notFound', { query: teamQuery }));
                return;
            }

            let citizenid: string | null = null;
            let playerName: string = '';

            if (playerQuery) {
                const cid = await resolvePlayer(playerQuery);
                if (!cid) {
                    await interaction.editReply(t('team.playerNotFound', { query: playerQuery }));
                    return;
                }
                citizenid = cid;
                playerName = playerQuery;
            } else if (discordUser) {
                const membersRes = await bridge.call('user.non-actions:teams.members', {
                    id: Number(team.id),
                });
                const members = membersRes?.members ?? membersRes?.rows ?? [];
                const found = members.find((m: any) => {
                    if (m.avatar && m.avatar.includes(discordUser.id)) return true;
                    const did = (m.identifiers?.discord || m.discord || '').replace('discord:', '');
                    return did === discordUser.id;
                });

                if (found) {
                    citizenid = found.citizenid;
                    playerName = found.name;
                } else {
                    await interaction.editReply(t('team.notMember', { user: discordUser.toString(), team: team.name }));
                    return;
                }
            }

            if (!citizenid) {
                await interaction.editReply(t('team.couldNotResolve'));
                return;
            }

            await bridge.call('user.actions:teams.remove_member', {
                id: Number(team.id),
                citizenid,
            });

            await interaction.editReply({ embeds: [
                new EmbedBuilder()
                    .setColor(0xef4444)
                    .setTitle(t('team.removedTitle'))
                    .setDescription(t('team.removedDesc', { player: playerName, team: team.name })),
            ] });
        } catch (e: any) {
            await interaction.editReply(t('team.failed', { error: e?.message || e }));
        }
    },
};
