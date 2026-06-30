import type { ChatInputCommandInteraction, SlashCommandBuilder, AutocompleteInteraction } from 'discord.js';
import { config } from '../config.js';

export interface BotCommand {
    data: SlashCommandBuilder;
    execute: (interaction: ChatInputCommandInteraction) => Promise<void>;
    autocomplete?: (interaction: AutocompleteInteraction) => Promise<void>;
}

import { statusCommand }  from './server/status.js';
import { playersCommand } from './server/players.js';
import { announceCommand } from './server/announce.js';
import { syncCommand }     from './server/sync.js';

import { kickCommand }         from './player/kick.js';
import { banCommand }          from './player/ban.js';
import { unbanCommand }        from './player/unban.js';
import { warnCommand }         from './player/warn.js';
import { jailCommand }         from './player/jail.js';
import { unjailCommand }       from './player/unjail.js';
import { freezeCommand, unfreezeCommand } from './player/freeze.js';
import { stripWeaponsCommand } from './player/stripweapons.js';

import { healCommand }      from './player/heal.js';
import { reviveCommand }    from './player/revive.js';
import { killCommand }      from './player/kill.js';
import { slapCommand }      from './player/slap.js';
import { explodeCommand }   from './player/explode.js';
import { giveItemCommand }  from './player/giveitem.js';
import { giveMoneyCommand } from './player/givemoney.js';
import { setJobCommand }    from './player/setjob.js';
import { setModelCommand }  from './player/setmodel.js';
import { wipeCommand }      from './player/wipe.js';

import { spawnVehicleCommand } from './vehicle/spawnvehicle.js';
import { vlookupCommand }      from './vehicle/vlookup.js';

import { banListCommand } from './info/banlist.js';
import { lookupCommand }  from './info/lookup.js';

import { teamListCommand }   from './team/list.js';
import { teamInfoCommand }   from './team/info.js';
import { teamAddCommand }    from './team/addmember.js';
import { teamRemoveCommand } from './team/removemember.js';
import { teamSyncCommand }   from './team/sync.js';

import { whitelistListCommand }   from './whitelist/list.js';
import { whitelistAddCommand }    from './whitelist/add.js';
import { whitelistRemoveCommand } from './whitelist/remove.js';
import { whitelistModeCommand }   from './whitelist/mode.js';

import { eventsListCommand }   from './event/list.js';
import { eventDetailCommand }  from './event/detail.js';
import { eventChannelCommand } from './event/channel.js';

import { ticketChannelCommand } from './ticket/channel.js';

import { languageCommand } from './system/language.js';

import { setRoleCommand } from './admin/setrole.js';
import { unstaffCommand } from './admin/unstaff.js';

export function loadCommands(): BotCommand[] {
    const all: BotCommand[] = [
        statusCommand,
        playersCommand,
        announceCommand,
        syncCommand,

        kickCommand,
        banCommand,
        unbanCommand,
        warnCommand,
        jailCommand,
        unjailCommand,
        freezeCommand,
        unfreezeCommand,
        stripWeaponsCommand,

        healCommand,
        reviveCommand,
        killCommand,
        slapCommand,
        explodeCommand,
        giveItemCommand,
        giveMoneyCommand,
        setJobCommand,
        setModelCommand,
        wipeCommand,

        spawnVehicleCommand,
        vlookupCommand,

        banListCommand,
        lookupCommand,

        teamListCommand,
        teamInfoCommand,
        teamAddCommand,
        teamRemoveCommand,
        teamSyncCommand,

        whitelistListCommand,
        whitelistAddCommand,
        whitelistRemoveCommand,
        whitelistModeCommand,

        eventsListCommand,
        eventDetailCommand,
        eventChannelCommand,

        ticketChannelCommand,

        languageCommand,

        setRoleCommand,
        unstaffCommand,
    ];

    if (!config.roleSyncEnabled) {
        const SYNC_ONLY = new Set(['sync', 'teamsync', 'setrole', 'unstaff']);
        return all.filter((c) => !SYNC_ONLY.has(c.data.name));
    }
    return all;
}
