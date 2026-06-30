
import { config } from './config.js';
import { startBot, client } from './discord/client.js';
import * as bridge from './bridge/agent-client.js';
import * as roleSync from './sync/role-sync.js';
import { initTeamSync } from './sync/team-sync.js';
import { registerEventSubscriptions } from './features/events.js';
import { registerTicketSubscriptions } from './features/tickets.js';

console.log('[bot] tw-adminmenu Discord Bot starting...');
console.log(`[bot] env: ${config.nodeEnv}`);

(async () => {
    try {
        if (config.botSecret && config.tenantId && config.serverIdLogical) {
            bridge.init(config.tenantId, config.serverIdLogical);
            bridge.connect();
            console.log('[bot] Agent bridge connecting...');
        } else {
            console.warn('[bot] BOT_SECRET / BOT_TENANT_ID / BOT_SERVER_ID not set — bridge disabled. Commands will return placeholder data.');
        }

        await startBot();
        console.log('[bot] Bot is running. Press Ctrl+C to stop.');

        registerEventSubscriptions(client);

        registerTicketSubscriptions(client);

        if (config.roleSyncEnabled && config.botGuildId) {
            bridge.waitReady().then(async () => {
                try {
                    const guild = await client.guilds.fetch(config.botGuildId);
                    roleSync.init(guild);
                    initTeamSync(guild);
                    roleSync.registerGameSubscriptions();
                    console.log(`[bot] Role + Team sync ready for guild: ${guild.name}`);
                } catch (e: any) {
                    console.error('[bot] Role sync init failed:', e?.message);
                }
            });
        } else if (config.roleSyncEnabled && !config.botGuildId) {
            console.warn('[bot] BOT_ROLE_SYNC=1 but BOT_GUILD_ID not set — role sync disabled.');
        }
    } catch (err) {
        console.error('[bot] Fatal startup error:', err);
        process.exit(1);
    }
})();
