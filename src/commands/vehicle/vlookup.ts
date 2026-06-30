import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { resolveVehicle, buildVehicleEmbed, buildVehicleActions } from '../_vehicle-resolve.js';
import { t } from '../../i18n/index.js';

export const vlookupCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('vehicle')
        .setDescription('Look up a vehicle by plate, model, or owner')
        .addStringOption(opt => opt.setName('query').setDescription('Plate number, model name, or owner name').setRequired(true)) as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();
        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.notConnectedTitle')).setColor(0xff5050).setDescription(t('common.notConnected')).setTimestamp()] });
            return;
        }

        const query = interaction.options.getString('query', true);

        try {
            const vehicle = await resolveVehicle(query);
            if (!vehicle) {
                await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('vlookup.notFoundTitle')).setColor(0xff5050).setDescription(t('vlookup.notFound', { query })).setTimestamp()] });
                return;
            }

            const embed = buildVehicleEmbed(vehicle);
            const rows = buildVehicleActions(vehicle.id);

            await interaction.editReply({ embeds: [embed], components: rows });
        } catch (e: any) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('vlookup.failedTitle')).setColor(0xff5050).setDescription(e?.message || String(e)).setTimestamp()] });
        }
    },
};
