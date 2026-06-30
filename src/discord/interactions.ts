import {
    type ButtonInteraction,
    type ModalSubmitInteraction,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
    PermissionFlagsBits,
} from 'discord.js';
import * as bridge from '../bridge/agent-client.js';
import { t } from '../i18n/index.js';
import { getTicketConfig } from '../features/tickets.js';
import { fetchPlayerInfo, playerSummaryLine } from '../commands/_resolve.js';
import { fetchVehicleById, vehicleSummaryLine } from '../commands/_vehicle-resolve.js';

async function getTeamMembers(teamId: string): Promise<{ team: any; citizenids: string[]; onlineCids: string[] } | null> {
    const detail = await bridge.call('user.non-actions:teams.detail', { id: Number(teamId) }).catch(() => null);
    const membersRes = await bridge.call('user.non-actions:teams.members', { id: Number(teamId) });
    const members = membersRes?.members ?? membersRes?.rows ?? [];
    const citizenids = members.map((m: any) => m.citizenid).filter(Boolean);
    const onlineCids = members.filter((m: any) => m.online).map((m: any) => m.citizenid).filter(Boolean);
    return { team: detail ?? { id: teamId, name: `#${teamId}` }, citizenids, onlineCids };
}

async function applyToAll(citizenids: string[], method: string, paramsFn: (cid: string) => Record<string, any>): Promise<{ ok: number; fail: number }> {
    let ok = 0, fail = 0;
    for (const cid of citizenids) {
        try { await bridge.call(method, paramsFn(cid)); ok++; } catch { fail++; }
    }
    return { ok, fail };
}

function teamResultEmbed(team: any, title: string, emoji: string, ok: number, fail: number, extra?: string, by?: string): EmbedBuilder {
    const color = team.color ? parseInt(String(team.color).replace('#', ''), 16) : 0x22c55e;
    const lines = [t('team.field.team', { name: team.name }), t('team.field.affected', { count: ok })];
    if (fail > 0) lines.push(t('team.field.failed', { count: fail }));
    if (extra) lines.push(extra);
    const embed = new EmbedBuilder()
        .setTitle(`${emoji} ${title}`)
        .setColor(fail > 0 ? 0xfbbf24 : color)
        .setDescription(lines.join('\n'))
        .setTimestamp();
    if (by) embed.setFooter({ text: t('common.by', { user: by }) });
    return embed;
}

function buildTeamModal(action: string, teamId: string): ModalBuilder | null {
    const modal = new ModalBuilder().setCustomId(`tmmodal:${action}:${teamId}`);
    if (action === 'giveitem') {
        modal.setTitle(t('tmmodal.giveitem.title'));
        modal.addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('item').setLabel(t('modal.item.label')).setStyle(TextInputStyle.Short).setRequired(true).setPlaceholder('bread')),
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('amount').setLabel(t('common.amount')).setStyle(TextInputStyle.Short).setRequired(false).setPlaceholder('1')),
        );
        return modal;
    }
    if (action === 'givemoney') {
        modal.setTitle(t('tmmodal.givemoney.title'));
        modal.addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('account').setLabel(t('tmmodal.givemoney.accountLabel')).setStyle(TextInputStyle.Short).setRequired(true).setPlaceholder('cash')),
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('amount').setLabel(t('common.amount')).setStyle(TextInputStyle.Short).setRequired(true).setPlaceholder('10000')),
        );
        return modal;
    }
    if (action === 'setjob') {
        modal.setTitle(t('tmmodal.setjob.title'));
        modal.addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('job').setLabel(t('modal.job.label')).setStyle(TextInputStyle.Short).setRequired(true).setPlaceholder('police')),
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('grade').setLabel(t('modal.grade.label')).setStyle(TextInputStyle.Short).setRequired(false).setPlaceholder('0')),
        );
        return modal;
    }
    if (action === 'kick') {
        modal.setTitle(t('tmmodal.kick.title'));
        modal.addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('reason').setLabel(t('common.reason')).setStyle(TextInputStyle.Short).setRequired(false).setPlaceholder(t('tmmodal.kick.reasonPlaceholder'))),
        );
        return modal;
    }
    if (action === 'ban') {
        modal.setTitle(t('tmmodal.ban.title'));
        modal.addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('reason').setLabel(t('common.reason')).setStyle(TextInputStyle.Short).setRequired(true)),
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('duration').setLabel(t('tmmodal.ban.durationLabel')).setStyle(TextInputStyle.Short).setRequired(false).setPlaceholder('perm')),
        );
        return modal;
    }
    return null;
}

const INSTANT_ACTIONS: Record<string, { rpc: string; titleKey: string; emoji: string; color: number; params?: Record<string, any> }> = {
    heal:    { rpc: 'user.actions:player.heal',    titleKey: 'paction.heal.title',   emoji: '💚', color: 0x3ddc84 },
    revive:  { rpc: 'user.actions:player.revive',  titleKey: 'paction.revive.title', emoji: '💚', color: 0x3ddc84 },
    kill:    { rpc: 'user.actions:player.kill',     titleKey: 'paction.kill.title',   emoji: '💀', color: 0xff5050 },
    freeze:  { rpc: 'user.actions:player.toggle',   titleKey: 'paction.freeze.title', emoji: '🧊', color: 0x4189e5, params: { kind: 'freeze', state: true } },
};

function buildModal(action: string, citizenId: string): ModalBuilder | null {
    const modal = new ModalBuilder().setCustomId(`pmodal:${action}:${citizenId}`);

    if (action === 'kick') {
        modal.setTitle(t('pmodal.kick.title'));
        modal.addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('reason').setLabel(t('common.reason')).setStyle(TextInputStyle.Short).setRequired(false).setPlaceholder(t('pmodal.kick.reasonPlaceholder')),
            ),
        );
        return modal;
    }

    if (action === 'warn') {
        modal.setTitle(t('pmodal.warn.title'));
        modal.addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('reason').setLabel(t('common.reason')).setStyle(TextInputStyle.Short).setRequired(true),
            ),
        );
        return modal;
    }

    if (action === 'jail') {
        modal.setTitle(t('pmodal.jail.title'));
        modal.addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('minutes').setLabel(t('pmodal.jail.minutesLabel')).setStyle(TextInputStyle.Short).setRequired(true).setPlaceholder('30'),
            ),
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('reason').setLabel(t('common.reason')).setStyle(TextInputStyle.Short).setRequired(false).setPlaceholder(t('pmodal.jail.reasonPlaceholder')),
            ),
        );
        return modal;
    }

    if (action === 'ban') {
        modal.setTitle(t('pmodal.ban.title'));
        modal.addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('reason').setLabel(t('common.reason')).setStyle(TextInputStyle.Short).setRequired(true),
            ),
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('duration').setLabel(t('pmodal.ban.durationLabel')).setStyle(TextInputStyle.Short).setRequired(false).setPlaceholder('perm'),
            ),
        );
        return modal;
    }

    if (action === 'giveitem') {
        modal.setTitle(t('pmodal.giveitem.title'));
        modal.addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('item').setLabel(t('modal.item.label')).setStyle(TextInputStyle.Short).setRequired(true).setPlaceholder('bread'),
            ),
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('amount').setLabel(t('common.amount')).setStyle(TextInputStyle.Short).setRequired(false).setPlaceholder('1'),
            ),
        );
        return modal;
    }

    if (action === 'givemoney') {
        modal.setTitle(t('pmodal.givemoney.title'));
        modal.addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('account').setLabel(t('pmodal.givemoney.accountLabel')).setStyle(TextInputStyle.Short).setRequired(true).setPlaceholder('cash'),
            ),
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('amount').setLabel(t('common.amount')).setStyle(TextInputStyle.Short).setRequired(true).setPlaceholder('10000'),
            ),
        );
        return modal;
    }

    if (action === 'setjob') {
        modal.setTitle(t('pmodal.setjob.title'));
        modal.addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('job').setLabel(t('modal.job.label')).setStyle(TextInputStyle.Short).setRequired(true).setPlaceholder('police'),
            ),
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('grade').setLabel(t('modal.grade.label')).setStyle(TextInputStyle.Short).setRequired(false).setPlaceholder('0'),
            ),
        );
        return modal;
    }

    if (action === 'spawnvehicle') {
        modal.setTitle(t('pmodal.spawnvehicle.title'));
        modal.addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('model').setLabel(t('pmodal.spawnvehicle.modelLabel')).setStyle(TextInputStyle.Short).setRequired(true).setPlaceholder('adder'),
            ),
        );
        return modal;
    }

    return null;
}

const VEHICLE_INSTANT: Record<string, { rpc: string; titleKey: string; emoji: string; color: number; params?: Record<string, any> }> = {
    repair:     { rpc: 'user.actions:vehicle.repair_by_id',    titleKey: 'vaction.repair.title',     emoji: '🔧', color: 0x3ddc84 },
    impound:    { rpc: 'user.actions:vehicle.send_to_impound', titleKey: 'vaction.impound.title',    emoji: '🅿️', color: 0xffce66 },
    garage:     { rpc: 'user.actions:vehicle.send_to_garage',  titleKey: 'vaction.garage.title',     emoji: '🏠', color: 0x3ddc84 },
    resetstate: { rpc: 'user.actions:vehicle.reset_state',     titleKey: 'vaction.resetstate.title', emoji: '🔄', color: 0x4189e5 },
    delete:     { rpc: 'user.actions:vehicle.delete',          titleKey: 'vaction.delete.title',     emoji: '🗑️', color: 0xff5050 },
};

function buildVehicleModal(action: string, vehicleId: string): ModalBuilder | null {
    const modal = new ModalBuilder().setCustomId(`vmodal:${action}:${vehicleId}`);

    if (action === 'changeplate') {
        modal.setTitle(t('vmodal.changeplate.title'));
        modal.addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('plate').setLabel(t('vmodal.changeplate.plateLabel')).setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(8),
            ),
        );
        return modal;
    }

    if (action === 'transfer') {
        modal.setTitle(t('vmodal.transfer.title'));
        modal.addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
                new TextInputBuilder().setCustomId('citizenid').setLabel(t('vmodal.transfer.citizenidLabel')).setStyle(TextInputStyle.Short).setRequired(true),
            ),
        );
        return modal;
    }

    return null;
}

export async function handleButton(interaction: ButtonInteraction) {
    const parts = interaction.customId.split(':');
    const [prefix, action, targetId] = parts;

    if (!bridge.isReady()) {
        await interaction.reply({ content: `⚠️ ${t('common.notConnected')}`, ephemeral: true });
        return;
    }

    if (prefix === 'transcript' && action === 'view' && targetId) {
        const viewerRoleId = getTicketConfig().viewerRoleId;
        if (viewerRoleId) {
            const member = interaction.guild
                ? await interaction.guild.members.fetch(interaction.user.id).catch(() => null)
                : null;
            const allowed = !!member && (
                member.roles.cache.has(viewerRoleId) ||
                member.permissions.has(PermissionFlagsBits.ManageGuild)
            );
            if (!allowed) {
                await interaction.reply({ content: `⛔ ${t('ticket.log.noViewPermission')}`, ephemeral: true });
                return;
            }
        }

        await interaction.deferReply({ ephemeral: true });
        try {
            const res = await bridge.call('user.non-actions:tickets.transcript_link', { ticketId: Number(targetId) });
            if (!res?.url) throw new Error(t('ticket.log.grantFailed'));
            const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
                new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(t('ticket.log.openTranscript')).setURL(res.url),
            );
            await interaction.editReply({ content: t('ticket.log.grantReady'), components: [row] });
        } catch (e: any) {
            await interaction.editReply({ content: `⚠️ ${e?.message || t('ticket.log.grantFailed')}` });
        }
        return;
    }

    if (prefix === 'paction' && action && targetId) {
        const instant = INSTANT_ACTIONS[action];
        if (instant) {
            await interaction.deferReply({ ephemeral: true });
            try {
                const info = await fetchPlayerInfo(targetId);
                await bridge.call(instant.rpc, { citizenId: targetId, ...instant.params });
                const embed = new EmbedBuilder()
                    .setTitle(`${instant.emoji} ${t(instant.titleKey)}`)
                    .setColor(instant.color)
                    .setTimestamp()
                    .setFooter({ text: t('common.by', { user: interaction.user.tag }) });
                if (info) embed.setDescription(playerSummaryLine(info));
                await interaction.editReply({ embeds: [embed] });
            } catch (e: any) {
                await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.failed')).setColor(0xff5050).setDescription(e?.message || String(e)).setTimestamp()] });
            }
            return;
        }

        const modal = buildModal(action, targetId);
        if (modal) { await interaction.showModal(modal); return; }
    }

    if (prefix === 'vaction' && action && targetId) {
        const vInstant = VEHICLE_INSTANT[action];
        if (vInstant) {
            await interaction.deferReply({ ephemeral: true });
            try {
                const v = await fetchVehicleById(targetId);
                await bridge.call(vInstant.rpc, { id: targetId });
                const embed = new EmbedBuilder()
                    .setTitle(`${vInstant.emoji} ${t(vInstant.titleKey)}`)
                    .setColor(vInstant.color)
                    .setTimestamp()
                    .setFooter({ text: t('common.by', { user: interaction.user.tag }) });
                if (v) embed.setDescription(vehicleSummaryLine(v));
                await interaction.editReply({ embeds: [embed] });
            } catch (e: any) {
                await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.failed')).setColor(0xff5050).setDescription(e?.message || String(e)).setTimestamp()] });
            }
            return;
        }

        const vModal = buildVehicleModal(action, targetId);
        if (vModal) { await interaction.showModal(vModal); return; }
    }

    if (prefix === 'tmaction' && action && targetId) {
        if (action === 'resetinv') {
            await interaction.deferReply({ ephemeral: true });
            try {
                const data = await getTeamMembers(targetId);
                if (!data || data.citizenids.length === 0) {
                    await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('team.noMembersTitle')).setColor(0xfbbf24).setDescription(t('team.noMembers'))] });
                    return;
                }
                let processed = 0, failed = data.citizenids.length;
                try {
                    const res = await bridge.call('user.actions:player.inventory.clear_many', { citizenIds: data.citizenids });
                    processed = Number(res?.processed ?? 0);
                    failed = Number(res?.failed ?? Math.max(0, data.citizenids.length - processed));
                } catch {}
                await interaction.editReply({ embeds: [teamResultEmbed(data.team, t('team.resetinv.title'), '🗑️', processed, failed, undefined, interaction.user.tag)] });
            } catch (e: any) {
                await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.failed')).setColor(0xff5050).setDescription(e?.message || String(e))] });
            }
            return;
        }
    }

    if (prefix === 'tmmodal' && action && targetId) {
        const tModal = buildTeamModal(action, targetId);
        if (tModal) { await interaction.showModal(tModal); return; }
    }

    await interaction.reply({ content: t('common.unknownAction'), ephemeral: true });
}

export async function handleModalSubmit(interaction: ModalSubmitInteraction) {
    const [prefix, action, targetId] = interaction.customId.split(':');

    if (!bridge.isReady()) {
        await interaction.reply({ content: `⚠️ ${t('common.notConnected')}`, ephemeral: true });
        return;
    }

    if (prefix === 'vmodal' && action && targetId) {
        await interaction.deferReply({ ephemeral: true });
        try {
            const v = await fetchVehicleById(targetId);
            let embed: EmbedBuilder;

            if (action === 'changeplate') {
                const plate = interaction.fields.getTextInputValue('plate').toUpperCase().trim();
                await bridge.call('user.actions:vehicle.change_plate', { id: targetId, plate });
                embed = new EmbedBuilder().setTitle(t('vmodal.plateChanged.title')).setColor(0x3ddc84).setTimestamp().setFooter({ text: t('common.by', { user: interaction.user.tag }) });
                if (v) embed.setDescription(vehicleSummaryLine(v));
                embed.addFields({ name: t('vmodal.field.newPlate'), value: `\`${plate}\``, inline: true });
            }
            else if (action === 'transfer') {
                const newCitizenId = interaction.fields.getTextInputValue('citizenid').trim();
                await bridge.call('user.actions:vehicle.transfer', { id: targetId, newCitizenId });
                embed = new EmbedBuilder().setTitle(t('vmodal.transferred.title')).setColor(0x4189e5).setTimestamp().setFooter({ text: t('common.by', { user: interaction.user.tag }) });
                if (v) embed.setDescription(vehicleSummaryLine(v));
                embed.addFields({ name: t('vmodal.field.newOwner'), value: `\`${newCitizenId}\``, inline: true });
            }
            else {
                await interaction.editReply({ content: t('common.unknownAction') });
                return;
            }

            await interaction.editReply({ embeds: [embed] });
        } catch (e: any) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.actionFailed')).setColor(0xff5050).setDescription(e?.message || String(e)).setTimestamp()] });
        }
        return;
    }

    if (prefix === 'tmmodal' && action && targetId) {
        await interaction.deferReply({ ephemeral: true });
        try {
            const data = await getTeamMembers(targetId);
            if (!data || data.citizenids.length === 0) {
                await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('team.noMembersTitle')).setColor(0xfbbf24).setDescription(t('team.noMembers'))] });
                return;
            }
            const { team, citizenids, onlineCids } = data;
            const by = interaction.user.tag;

            if (action === 'giveitem') {
                const item = interaction.fields.getTextInputValue('item');
                const amount = parseInt(interaction.fields.getTextInputValue('amount')) || 1;
                const { ok, fail } = await applyToAll(citizenids, 'user.actions:player.inventory.give', (cid) => ({ citizenId: cid, item, amount }));
                await interaction.editReply({ embeds: [teamResultEmbed(team, t('tmmodal.giveitem.resultTitle'), '🎁', ok, fail, t('tmmodal.giveitem.extra', { amount, item }), by)] });
            }
            else if (action === 'givemoney') {
                const account = interaction.fields.getTextInputValue('account').toLowerCase().trim();
                const amount = parseInt(interaction.fields.getTextInputValue('amount')) || 0;
                const { ok, fail } = await applyToAll(citizenids, 'user.actions:player.money.modify', (cid) => ({ citizenId: cid, account, action: 'add', amount, reason: 'Team bulk action via Discord' }));
                await interaction.editReply({ embeds: [teamResultEmbed(team, t('tmmodal.givemoney.resultTitle'), '💰', ok, fail, t('tmmodal.givemoney.extra', { amount: amount.toLocaleString(), account }), by)] });
            }
            else if (action === 'setjob') {
                const jobName = interaction.fields.getTextInputValue('job');
                const grade = parseInt(interaction.fields.getTextInputValue('grade')) || 0;
                const { ok, fail } = await applyToAll(citizenids, 'user.actions:player.set_job', (cid) => ({ citizenId: cid, jobName, grade }));
                await interaction.editReply({ embeds: [teamResultEmbed(team, t('tmmodal.setjob.resultTitle'), '💼', ok, fail, t('tmmodal.setjob.extra', { job: jobName, grade }), by)] });
            }
            else if (action === 'kick') {
                const reason = interaction.fields.getTextInputValue('reason') || t('tmmodal.kick.defaultReason');
                if (onlineCids.length === 0) {
                    await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('team.noOnlineTitle')).setColor(0xfbbf24).setDescription(t('team.noOnlineKick'))] });
                    return;
                }
                const { ok, fail } = await applyToAll(onlineCids, 'user.actions:player.kick', (cid) => ({ citizenId: cid, reason }));
                await interaction.editReply({ embeds: [teamResultEmbed(team, t('tmmodal.kick.resultTitle'), '👢', ok, fail, t('tmmodal.kick.extra', { reason }), by)] });
            }
            else if (action === 'ban') {
                const reason = interaction.fields.getTextInputValue('reason');
                const duration = interaction.fields.getTextInputValue('duration') || 'perm';
                const { ok, fail } = await applyToAll(citizenids, 'user.actions:player.ban', (cid) => ({ citizenId: cid, reason, duration, category: 'other', type: duration === 'perm' ? 'permanent' : 'temp' }));
                await interaction.editReply({ embeds: [teamResultEmbed(team, t('tmmodal.ban.resultTitle'), '🔨', ok, fail, t('tmmodal.ban.extra', { reason, duration }), by)] });
            }
            else {
                await interaction.editReply({ content: t('common.unknownAction') });
            }
        } catch (e: any) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.actionFailed')).setColor(0xff5050).setDescription(e?.message || String(e))] });
        }
        return;
    }

    if (prefix !== 'pmodal' || !action || !targetId) return;
    const citizenId = targetId;

    await interaction.deferReply({ ephemeral: true });

    try {
        const info = await fetchPlayerInfo(citizenId);
        let embed: EmbedBuilder;

        if (action === 'kick') {
            const reason = interaction.fields.getTextInputValue('reason') || t('pmodal.kick.defaultReason');
            await bridge.call('user.actions:player.kick', { citizenId, reason });
            embed = new EmbedBuilder().setTitle(t('pmodal.kicked.title')).setColor(0x3ddc84).setTimestamp().setFooter({ text: t('common.by', { user: interaction.user.tag }) });
            if (info) embed.setDescription(playerSummaryLine(info));
            embed.addFields({ name: t('common.reason'), value: reason });
        }
        else if (action === 'warn') {
            const reason = interaction.fields.getTextInputValue('reason');
            await bridge.call('user.actions:player.warn', { citizenId, reason });
            embed = new EmbedBuilder().setTitle(t('pmodal.warned.title')).setColor(0xffce66).setTimestamp().setFooter({ text: t('common.by', { user: interaction.user.tag }) });
            if (info) embed.setDescription(playerSummaryLine(info));
            embed.addFields({ name: t('common.reason'), value: reason });
        }
        else if (action === 'jail') {
            const minutes = parseInt(interaction.fields.getTextInputValue('minutes')) || 30;
            const reason = interaction.fields.getTextInputValue('reason') || t('pmodal.jail.defaultReason');
            await bridge.call('user.actions:player.jail', { citizenId, minutes, reason });
            embed = new EmbedBuilder().setTitle(t('pmodal.jailed.title')).setColor(0xa882ff).setTimestamp().setFooter({ text: t('common.by', { user: interaction.user.tag }) });
            if (info) embed.setDescription(playerSummaryLine(info));
            embed.addFields({ name: t('common.duration'), value: t('pmodal.jailed.minutesValue', { minutes }), inline: true }, { name: t('common.reason'), value: reason });
        }
        else if (action === 'ban') {
            const reason = interaction.fields.getTextInputValue('reason');
            const duration = interaction.fields.getTextInputValue('duration') || 'perm';
            await bridge.call('user.actions:player.ban', { citizenId, reason, duration, category: 'other', type: duration === 'perm' ? 'permanent' : 'temp' });
            embed = new EmbedBuilder().setTitle(t('pmodal.banned.title')).setColor(0xff5050).setTimestamp().setFooter({ text: t('common.by', { user: interaction.user.tag }) });
            if (info) embed.setDescription(playerSummaryLine(info));
            embed.addFields({ name: t('common.duration'), value: duration, inline: true }, { name: t('common.reason'), value: reason });
        }
        else if (action === 'giveitem') {
            const item = interaction.fields.getTextInputValue('item');
            const amount = parseInt(interaction.fields.getTextInputValue('amount')) || 1;
            await bridge.call('user.actions:player.inventory.give', { citizenId, item, amount });
            embed = new EmbedBuilder().setTitle(t('pmodal.itemGiven.title')).setColor(0x3ddc84).setTimestamp().setFooter({ text: t('common.by', { user: interaction.user.tag }) });
            if (info) embed.setDescription(playerSummaryLine(info));
            embed.addFields({ name: t('pmodal.field.item'), value: item, inline: true }, { name: t('common.amount'), value: String(amount), inline: true });
        }
        else if (action === 'givemoney') {
            const account = interaction.fields.getTextInputValue('account').toLowerCase().trim();
            const amount = parseInt(interaction.fields.getTextInputValue('amount')) || 0;
            if (!['cash', 'bank', 'crypto'].includes(account)) {
                await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('pmodal.invalidAccount.title')).setColor(0xff5050).setDescription(t('pmodal.invalidAccount.desc')).setTimestamp()] });
                return;
            }
            if (amount <= 0) {
                await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('pmodal.invalidAmount.title')).setColor(0xff5050).setDescription(t('pmodal.invalidAmount.desc')).setTimestamp()] });
                return;
            }
            await bridge.call('user.actions:player.money.modify', { citizenId, account, action: 'add', amount, reason: 'Given via Discord bot' });
            embed = new EmbedBuilder().setTitle(t('pmodal.moneyGiven.title')).setColor(0x3ddc84).setTimestamp().setFooter({ text: t('common.by', { user: interaction.user.tag }) });
            if (info) embed.setDescription(playerSummaryLine(info));
            embed.addFields({ name: t('pmodal.field.account'), value: account, inline: true }, { name: t('common.amount'), value: `$${amount.toLocaleString()}`, inline: true });
        }
        else if (action === 'setjob') {
            const jobName = interaction.fields.getTextInputValue('job');
            const grade = parseInt(interaction.fields.getTextInputValue('grade')) || 0;
            await bridge.call('user.actions:player.set_job', { citizenId, jobName, grade });
            embed = new EmbedBuilder().setTitle(t('pmodal.jobUpdated.title')).setColor(0x4189e5).setTimestamp().setFooter({ text: t('common.by', { user: interaction.user.tag }) });
            if (info) embed.setDescription(playerSummaryLine(info));
            embed.addFields({ name: t('pmodal.field.job'), value: jobName, inline: true }, { name: t('pmodal.field.grade'), value: String(grade), inline: true });
        }
        else if (action === 'spawnvehicle') {
            const model = interaction.fields.getTextInputValue('model');
            await bridge.call('user.actions:vehicle.spawn', { citizenId, model, fuel: 100, persist: false });
            embed = new EmbedBuilder().setTitle(t('pmodal.vehicleSpawned.title')).setColor(0x3ddc84).setTimestamp().setFooter({ text: t('common.by', { user: interaction.user.tag }) });
            if (info) embed.setDescription(playerSummaryLine(info));
            embed.addFields({ name: t('pmodal.field.model'), value: `\`${model}\``, inline: true });
        }
        else {
            await interaction.editReply({ content: t('common.unknownAction') });
            return;
        }

        await interaction.editReply({ embeds: [embed] });
    } catch (e: any) {
        await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.actionFailed')).setColor(0xff5050).setDescription(e?.message || String(e)).setTimestamp()] });
    }
}
