import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { ChatInputCommandInteraction } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { resolvePlayer } from '../_resolve.js';
import { t } from '../../i18n/index.js';

export const teamAddCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('teamadd')
        .setDescription('Add a player to a team')
        .addStringOption(o => o.setName('team').setDescription('Team name or ID').setRequired(true))
        .addStringOption(o => o.setName('player').setDescription('Player name or citizen ID').setRequired(false))
        .addUserOption(o => o.setName('discord').setDescription('Discord user to add').setRequired(false)) as SlashCommandBuilder,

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
                const snapshot = await bridge.call('user.non-actions:monitor.snapshot', {});
                const players = snapshot?.players ?? [];
                const found = players.find((p: any) => {
                    const ids = p.identifiers || {};
                    const did = (ids.discord || '').replace('discord:', '');
                    if (did === discordUser.id) return true;
                    if (p.avatar && p.avatar.includes(discordUser.id)) return true;
                    const flat = JSON.stringify(p);
                    return flat.includes(discordUser.id);
                });

                if (found) {
                    citizenid = found.citizenid;
                    playerName = found.name;
                }

                if (!citizenid) {
                    try {
                        const teamsRes = await bridge.call('user.non-actions:teams.list', {
                            filters: { status: 'active' }, page: 1, perPage: 100,
                        });
                        const allTeams = teamsRes?.rows ?? [];
                        for (const tm of allTeams) {
                            const mRes = await bridge.call('user.non-actions:teams.members', { id: Number(tm.id) });
                            const mems = mRes?.members ?? mRes?.rows ?? [];
                            const m = mems.find((m: any) => m.avatar && m.avatar.includes(discordUser.id));
                            if (m) {
                                citizenid = m.citizenid;
                                playerName = m.name;
                                break;
                            }
                        }
                    } catch {}
                }

                if (!citizenid) {
                    try {
                        const searchRes = await bridge.call('user.non-actions:player.search', {
                            query: discordUser.id, type: 'discord',
                        });
                        const results = searchRes?.players ?? searchRes?.rows ?? [];
                        if (results.length > 0) {
                            citizenid = results[0].citizenid;
                            playerName = results[0].name || discordUser.displayName;
                        }
                    } catch {}
                }

                if (!citizenid) {
                    await interaction.editReply(t('team.noInGamePlayer', { user: discordUser.toString() }));
                    return;
                }
            }

            if (!citizenid) {
                await interaction.editReply(t('team.couldNotResolve'));
                return;
            }

            await bridge.call('user.actions:teams.add_members', {
                id: Number(team.id),
                citizenids: [citizenid],
            });

            const color = team.color ? parseInt(team.color.replace('#', ''), 16) : 0x22c55e;

            await interaction.editReply({ embeds: [
                new EmbedBuilder()
                    .setColor(color)
                    .setTitle(t('team.addedTitle'))
                    .setDescription(t('team.addedDesc', { player: playerName, team: team.name }))
                    .addFields(
                        { name: t('team.fieldTeam'), value: team.name, inline: true },
                        { name: t('team.fieldPlayer'), value: playerName, inline: true },
                        { name: t('team.fieldCitizenId'), value: citizenid, inline: true },
                    ),
            ] });
        } catch (e: any) {
            await interaction.editReply(t('team.failed', { error: e?.message || e }));
        }
    },
};
