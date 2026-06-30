
import { REST, Routes } from 'discord.js';
import { config } from '../config.js';
import { loadCommands } from '../commands/index.js';
import { t } from '../i18n/index.js';

function localizeCommand(json: any): any {
    const apply = (obj: any, key: string) => {
        const tr = t(key);
        if (tr && tr !== key) obj.description = String(tr).slice(0, 100);
    };
    const walk = (opts: any[] | undefined, prefix: string) => {
        for (const o of opts || []) {
            const key = `${prefix}.${o.name}`;
            apply(o, key);
            if (Array.isArray(o.options)) walk(o.options, key);
        }
    };
    apply(json, `cmd.${json.name}`);
    walk(json.options, `cmd.${json.name}`);
    return json;
}

const commands = loadCommands().map((c) => localizeCommand(c.data.toJSON()));
const rest = new REST({ version: '10' }).setToken(config.discordToken);

(async () => {
    try {
        const guildId = config.botGuildId;

        if (guildId) {
            console.log(`[deploy] Registering ${commands.length} command(s) to guild ${guildId}...`);
            await rest.put(
                Routes.applicationGuildCommands(config.discordClientId, guildId),
                { body: commands },
            );
            console.log('[deploy] Guild commands registered (instant).');

            const globalExisting = await rest.get(
                Routes.applicationCommands(config.discordClientId),
            ) as any[];
            const entryPoints = globalExisting.filter((c: any) => c.type === 4);
            if (globalExisting.length > entryPoints.length) {
                await rest.put(
                    Routes.applicationCommands(config.discordClientId),
                    {
                        body: entryPoints.map((c: any) => ({
                            name: c.name,
                            description: c.description || '',
                            type: c.type,
                            ...(c.handler !== undefined ? { handler: c.handler } : {}),
                        })),
                    },
                );
                console.log(`[deploy] Cleared ${globalExisting.length - entryPoints.length} stale global command(s); kept ${entryPoints.length} entry point(s). May take up to 1h to vanish.`);
            }
        } else {
            console.log(`[deploy] Registering ${commands.length} command(s) globally...`);
            const existing = await rest.get(
                Routes.applicationCommands(config.discordClientId),
            ) as any[];
            const entryPoint = existing.filter((c: any) => c.type === 4);
            const merged = [...commands, ...entryPoint.map((c: any) => ({
                name: c.name,
                description: c.description || '',
                type: c.type,
                handler: c.handler,
            }))];
            await rest.put(
                Routes.applicationCommands(config.discordClientId),
                { body: merged },
            );
            console.log('[deploy] Global commands registered.');
        }
    } catch (err) {
        console.error('[deploy] Failed:', err);
        process.exit(1);
    }
})();
