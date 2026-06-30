import { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import * as bridge from '../bridge/agent-client.js';
import { t } from '../i18n/index.js';

export interface VehicleInfo {
    id: string | number;
    name: string;
    model: string;
    plate: string;
    type: string;
    fuel: number;
    engineDamage: number;
    bodyDamage: number;
    state: number;
    owner: {
        name: string;
        citizenId: string;
        online: boolean;
    };
}

const STATE_MAP: Record<number, { labelKey: string; emoji: string; color: string }> = {
    0: { labelKey: 'vehicle.stateOnStreets', emoji: '🟢', color: 'green' },
    1: { labelKey: 'vehicle.stateInGarage', emoji: '🟡', color: 'yellow' },
    2: { labelKey: 'vehicle.stateImpounded', emoji: '🔴', color: 'red' },
};

export async function resolveVehicle(query: string): Promise<VehicleInfo | null> {
    try {
        const bundle = await bridge.call('user.non-actions:vehicle.bundle', {
            limit: 5,
            offset: 0,
            sort: 'nameAZ',
            search: query,
        });
        const rows = Array.isArray(bundle?.rows) ? bundle.rows : [];
        if (rows.length === 0) return null;

        const match = rows[0];
        const detail = await bridge.call('user.non-actions:vehicle.detail', { id: match.id });
        if (!detail) return null;

        return parseVehicleDetail(detail);
    } catch {
        return null;
    }
}

export async function fetchVehicleById(id: string | number): Promise<VehicleInfo | null> {
    try {
        const detail = await bridge.call('user.non-actions:vehicle.detail', { id });
        if (!detail) return null;
        return parseVehicleDetail(detail);
    } catch {
        return null;
    }
}

function parseVehicleDetail(detail: any): VehicleInfo {
    const info = detail.info ?? detail;
    const owner = detail.owner ?? {};

    const fuel = info.fuel ?? detail.fuel ?? 0;
    const normalizedFuel = fuel <= 1 ? Math.round(fuel * 100) : Math.round(fuel);

    const unknown = t('vehicle.unknown');

    return {
        id: detail.id ?? info.id,
        name: info.name || detail.name || info.model || detail.model || unknown,
        model: info.model || detail.model || info.name || detail.name || unknown,
        plate: info.plate || detail.plate || unknown,
        type: info.type || detail.type || unknown,
        fuel: normalizedFuel,
        engineDamage: Math.round(info.engineDamage ?? detail.engineDamage ?? 0),
        bodyDamage: Math.round(info.bodyDamage ?? detail.bodyDamage ?? 0),
        state: info.state ?? detail.state ?? 0,
        owner: {
            name: owner.firstName && owner.lastName
                ? `${owner.firstName} ${owner.lastName}`
                : owner.name || unknown,
            citizenId: owner.citizenid || owner.citizenId || unknown,
            online: !!owner.online,
        },
    };
}

function fuelBar(pct: number): string {
    const filled = Math.round(pct / 10);
    return '█'.repeat(filled) + '░'.repeat(10 - filled) + ` ${pct}%`;
}

function healthBar(dmg: number): string {
    const health = 100 - dmg;
    const filled = Math.round(health / 10);
    return '█'.repeat(filled) + '░'.repeat(10 - filled) + ` ${health}%`;
}

export function buildVehicleEmbed(v: VehicleInfo): EmbedBuilder {
    const st = STATE_MAP[v.state] ?? STATE_MAP[0]!;
    const statusColor = v.state === 0 ? 0x3ddc84 : v.state === 1 ? 0xffce66 : 0xff5050;
    const ownerStatus = v.owner.online ? '🟢' : '🔴';

    const embed = new EmbedBuilder()
        .setTitle(`${v.name.toUpperCase()}`)
        .setColor(statusColor)
        .setTimestamp()
        .setFooter({ text: 'tw-adminmenu' });

    let desc = `**${t('vehicle.plate')}:** \`${v.plate}\`  •  **${t('vehicle.type')}:** ${v.type}\n`;
    desc += `**${t('vehicle.status')}:** ${st.emoji} ${t(st.labelKey)}\n`;
    desc += `**${t('vehicle.owner')}:** ${ownerStatus} ${v.owner.name} (\`${v.owner.citizenId}\`)`;
    embed.setDescription(desc);

    embed.addFields({
        name: t('vehicle.condition'),
        value: `\`\`\`\n${t('vehicle.fuel')}    ${fuelBar(v.fuel)}\n${t('vehicle.engine')}  ${healthBar(v.engineDamage)}\n${t('vehicle.body')}    ${healthBar(v.bodyDamage)}\n\`\`\``,
        inline: false,
    });

    return embed;
}

export function buildVehicleActions(vehicleId: string | number): ActionRowBuilder<ButtonBuilder>[] {
    const vid = String(vehicleId);

    const row1 = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`vaction:repair:${vid}`).setLabel(t('vehicle.btn.repair')).setEmoji('🔧').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`vaction:impound:${vid}`).setLabel(t('vehicle.btn.impound')).setEmoji('🅿️').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`vaction:garage:${vid}`).setLabel(t('vehicle.btn.toGarage')).setEmoji('🏠').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`vaction:resetstate:${vid}`).setLabel(t('vehicle.btn.resetState')).setEmoji('🔄').setStyle(ButtonStyle.Secondary),
    );

    const row2 = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`vaction:changeplate:${vid}`).setLabel(t('vehicle.btn.changePlate')).setEmoji('🔖').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`vaction:transfer:${vid}`).setLabel(t('vehicle.btn.transfer')).setEmoji('🔁').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`vaction:delete:${vid}`).setLabel(t('vehicle.btn.delete')).setEmoji('🗑️').setStyle(ButtonStyle.Danger),
    );

    return [row1, row2];
}

export function vehicleSummaryLine(v: VehicleInfo): string {
    const st = STATE_MAP[v.state] ?? STATE_MAP[0]!;
    const ownerPart = t('vehicle.summaryOwner', { name: v.owner.name, citizenId: v.owner.citizenId });
    return `${st.emoji} **${v.name.toUpperCase()}** — \`${v.plate}\` — ${ownerPart}`;
}
