
import WebSocket from 'ws';
import { AsyncLocalStorage } from 'async_hooks';
import { config } from '../config.js';

type ActorCtx = { discordUserId: string; username?: string };
const actorALS = new AsyncLocalStorage<ActorCtx>();
export function runWithActor<T>(ctx: ActorCtx, fn: () => T): T {
    return actorALS.run(ctx, fn);
}

let ws: WebSocket | null = null;
let nextId = 1;
const pending = new Map<number, {
    resolve: (v: any) => void;
    reject: (e: Error) => void;
    timer: ReturnType<typeof setTimeout>;
}>();
const subscribers = new Map<string, Set<(params: any) => void>>();
let _ready = false;
let _readyResolve: (() => void) | null = null;
const _readyPromise = new Promise<void>((r) => { _readyResolve = r; });

let _tenantId: string | null = null;
let _serverIdLogical: string | null = null;

export function init(tenantId: string, serverIdLogical: string) {
    _tenantId = tenantId;
    _serverIdLogical = serverIdLogical;
}

export function connect() {
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;

    const url = `${config.agentUrl}?secret=${encodeURIComponent(config.botSecret)}`;
    ws = new WebSocket(url);

    ws.on('open', async () => {
        console.log('[bridge] Connected to agent gateway');
        if (_tenantId && _serverIdLogical) {
            try {
                await call('bot.init', { tenantId: _tenantId, serverIdLogical: _serverIdLogical });
                console.log(`[bridge] Initialized: tenant=${_tenantId} server=${_serverIdLogical}`);
            } catch (e: any) {
                console.error('[bridge] bot.init failed:', e?.message || e);
            }
        }
        _ready = true;
        if (_readyResolve) { _readyResolve(); _readyResolve = null; }
    });

    ws.on('message', (raw) => {
        let frame: any;
        try { frame = JSON.parse(String(raw)); } catch { return; }

        if (frame.id !== undefined && (frame.result !== undefined || frame.error !== undefined)) {
            const entry = pending.get(Number(frame.id));
            if (entry) {
                pending.delete(Number(frame.id));
                clearTimeout(entry.timer);
                if (frame.error) {
                    entry.reject(new Error(frame.error.message || JSON.stringify(frame.error)));
                } else {
                    entry.resolve(frame.result);
                }
            }
            return;
        }

        if (frame.method) {
            const set = subscribers.get(frame.method);
            if (config.debugBridge) {
                console.log(`[bridge] ← notify ${frame.method} (${set ? set.size : 0} subscribers)`);
            }
            if (set) {
                for (const fn of set) {
                    try { fn(frame.params || {}); } catch (e) { console.warn('[bridge] subscriber error:', e); }
                }
            }
        }
    });

    ws.on('close', () => {
        console.log('[bridge] Disconnected from agent, reconnecting in 5s...');
        _ready = false;
        ws = null;
        setTimeout(connect, 5000);
    });

    ws.on('error', (err) => {
        console.error('[bridge] WS error:', err.message);
    });
}

export async function call(method: string, params: Record<string, any> = {}, timeoutMs = 30_000): Promise<any> {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
        throw new Error('not connected to agent');
    }
    const id = nextId++;
    const ctx = actorALS.getStore();
    const outParams = ctx?.discordUserId
        ? { ...params, actorDiscordId: ctx.discordUserId, actorName: ctx.username }
        : params;
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            pending.delete(id);
            reject(new Error('timeout'));
        }, timeoutMs);
        pending.set(id, { resolve, reject, timer });
        ws!.send(JSON.stringify({ jsonrpc: '2.0', id, method, params: outParams }));
    });
}

export function on(method: string, fn: (params: any) => void): () => void {
    let set = subscribers.get(method);
    if (!set) { set = new Set(); subscribers.set(method, set); }
    set.add(fn);
    return () => set!.delete(fn);
}

export function isReady(): boolean { return _ready; }
export function waitReady(): Promise<void> { return _readyPromise; }
