import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import type { BotCommand } from '../index.js';
import { t, setLocale, getLocale, availableLocales, LOCALE_NAMES } from '../../i18n/index.js';

const LANG_CHOICES = availableLocales().map(l => ({ name: LOCALE_NAMES[l] ?? l, value: l }));

export const languageCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('language')
        .setDescription('Change the bot language · Bot dilini değiştir')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addSubcommand(sc =>
            sc.setName('set')
                .setDescription('Set the bot language')
                .addStringOption(o =>
                    o.setName('language').setDescription('Language').setRequired(true).addChoices(...LANG_CHOICES)))
        .addSubcommand(sc => sc.setName('show').setDescription('Show the current language')) as SlashCommandBuilder,

    async execute(interaction) {
        const sub = interaction.options.getSubcommand();

        if (sub === 'set') {
            const loc = interaction.options.getString('language', true);
            if (!setLocale(loc)) {
                await interaction.reply({
                    ephemeral: true,
                    embeds: [new EmbedBuilder().setColor(0xff5050).setDescription(t('lang.set.invalid', { lang: loc }))],
                });
                return;
            }
            await interaction.reply({
                ephemeral: true,
                embeds: [new EmbedBuilder()
                    .setColor(0x3ddc84)
                    .setTitle(t('lang.set.title'))
                    .setDescription(t('lang.set.desc', { lang: LOCALE_NAMES[loc] ?? loc }))],
            });
            return;
        }

        const cur = getLocale();
        const list = availableLocales().map(l => LOCALE_NAMES[l] ?? l).join(', ');
        await interaction.reply({
            ephemeral: true,
            embeds: [new EmbedBuilder()
                .setColor(0x4189e5)
                .setTitle(t('lang.show.title'))
                .setDescription(t('lang.show.desc', { lang: LOCALE_NAMES[cur] ?? cur, list }))],
        });
    },
};
