import {
    Client,
    GatewayIntentBits,
    Collection,
    type ChatInputCommandInteraction,
} from 'discord.js';
import { config } from '../config.js';
import { loadCommands, type BotCommand } from '../commands/index.js';
import { handleButton, handleModalSubmit } from './interactions.js';
import { handleDiscordMemberUpdate } from '../sync/role-sync.js';
import { runWithActor } from '../bridge/agent-client.js';

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
    ],
});

const commands = new Collection<string, BotCommand>();

client.once('ready', (c) => {
    console.log(`[bot] Discord ready as ${c.user.tag} (${c.user.id})`);
    console.log(`[bot] Serving ${c.guilds.cache.size} guild(s)`);
});

client.on('interactionCreate', async (interaction) => {
    if (interaction.isAutocomplete()) {
        const cmd = commands.get(interaction.commandName);
        if (!cmd?.autocomplete) return;
        try {
            await cmd.autocomplete(interaction);
        } catch (err) {
            console.error(`[bot] Autocomplete /${interaction.commandName} error:`, err);
        }
        return;
    }

    if (interaction.isChatInputCommand()) {
        const cmd = commands.get(interaction.commandName);
        if (!cmd) {
            await interaction.reply({ content: 'Unknown command.', ephemeral: true });
            return;
        }
        try {
            await runWithActor(
                { discordUserId: interaction.user.id, username: interaction.user.username },
                () => cmd.execute(interaction),
            );
        } catch (err) {
            console.error(`[bot] Command /${interaction.commandName} error:`, err);
            const msg = { content: 'An error occurred.', ephemeral: true };
            if (interaction.replied || interaction.deferred) {
                await interaction.followUp(msg).catch(() => {});
            } else {
                await interaction.reply(msg).catch(() => {});
            }
        }
        return;
    }

    if (interaction.isButton()) {
        try {
            await runWithActor(
                { discordUserId: interaction.user.id, username: interaction.user.username },
                () => handleButton(interaction),
            );
        } catch (err) {
            console.error('[bot] Button error:', err);
            const msg = { content: 'An error occurred.', ephemeral: true };
            if (interaction.replied || interaction.deferred) {
                await interaction.followUp(msg).catch(() => {});
            } else {
                await interaction.reply(msg).catch(() => {});
            }
        }
        return;
    }

    if (interaction.isModalSubmit()) {
        try {
            await runWithActor(
                { discordUserId: interaction.user.id, username: interaction.user.username },
                () => handleModalSubmit(interaction),
            );
        } catch (err) {
            console.error('[bot] Modal error:', err);
            const msg = { content: 'An error occurred.', ephemeral: true };
            if (interaction.replied || interaction.deferred) {
                await interaction.followUp(msg).catch(() => {});
            } else {
                await interaction.reply(msg).catch(() => {});
            }
        }
        return;
    }
});

if (config.roleSyncEnabled) {
    client.on('guildMemberUpdate', async (oldMember, newMember) => {
        if (newMember.user.bot) return;
        try {
            await handleDiscordMemberUpdate(oldMember as import('discord.js').GuildMember, newMember);
        } catch (err) {
            console.error('[sync] guildMemberUpdate error:', err);
        }
    });
}

export async function startBot(): Promise<typeof client> {
    const loaded = loadCommands();
    for (const cmd of loaded) {
        commands.set(cmd.data.name, cmd);
    }
    console.log(`[bot] ${loaded.length} command(s) loaded`);

    await client.login(config.discordToken);
    return client;
}

export { client, commands };
