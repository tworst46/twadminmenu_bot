// Bot environment configuration.
// Reads from .env file in the project root.
import 'dotenv/config';

function required(key: string): string {
    const v = process.env[key];
    if (!v || v.trim() === '') {
        console.error(`[bot] Missing required env var: ${key}`);
        process.exit(1);
    }
    return v.trim();
}

function optional(key: string, fallback: string): string {
    return (process.env[key] || '').trim() || fallback;
}

export const config = {
    // Discord
    discordToken:    required('DISCORD_BOT_TOKEN'),
    discordClientId: optional('DISCORD_BOT_CLIENT_ID', ''),

    // Tworst Cloud connection
    agentUrl:  optional('BOT_AGENT_URL', 'wss://panel.tworst.com/bot'),
    botSecret: required('BOT_SECRET'),

    // Tenant / Server targeting (which FiveM server this bot manages)
    tenantId:        optional('BOT_TENANT_ID', ''),
    serverIdLogical: optional('BOT_SERVER_ID', ''),

    // Role sync — bidirectional staff/role sync between game and Discord
    botGuildId:      optional('BOT_GUILD_ID', ''),
    botRolePrefix:   optional('BOT_ROLE_PREFIX', 'TW | '),
    roleSyncEnabled: optional('BOT_ROLE_SYNC', '0') === '1',

    // Event announcements — when an in-game event schedule is created/updated/
    // cancelled (or about to start), the bot posts to a channel and DMs staff.
    // The channel + mention role are normally set at runtime via /event-channel
    // (persisted to data/event-config.json); these are optional defaults.
    // BOT_EVENT_DM_STAFF=0 turns off the per-staff DMs (channel-only).
    eventChannelId:     optional('BOT_EVENT_CHANNEL_ID', ''),
    eventMentionRoleId: optional('BOT_EVENT_MENTION_ROLE_ID', ''),
    eventDmStaff:       optional('BOT_EVENT_DM_STAFF', '1') === '1',

    // Ticket-log channel — where the bot posts a log (with the transcript link)
    // when a ticket is resolved/closed in-game. Normally set at runtime via
    // /ticket-channel (persisted to data/ticket-config.json); these are defaults.
    ticketChannelId:     optional('BOT_TICKET_CHANNEL_ID', ''),
    ticketMentionRoleId: optional('BOT_TICKET_MENTION_ROLE_ID', ''),
    // Restrict the "View Transcript" button to members with this role (empty =
    // anyone who can see the ticket-log channel). Set at runtime via /ticket-channel.
    ticketViewerRoleId:  optional('BOT_TICKET_VIEWER_ROLE_ID', ''),

    // Default UI language for all bot responses. Changed at runtime via
    // /language (persisted to data/bot-config.json); this is just the fallback
    // before anyone sets it. One of: en, tr, de, fr, es, pt, ru, pl, nl, it, ro, ar.
    locale: optional('BOT_LOCALE', 'en'),

    nodeEnv: optional('NODE_ENV', 'development'),

    // Verbose bridge logging — logs every incoming FX notification (state.snapshot
    // fires every few seconds, so this is noisy). Off by default; set
    // BOT_DEBUG_BRIDGE=1 to troubleshoot the agent connection.
    debugBridge: optional('BOT_DEBUG_BRIDGE', '') === '1',
} as const;
