// 操作頁與 OBS 擷取頁之間的傳輸層。
// 同一個瀏覽器走 BroadcastChannel；不同瀏覽器（Chrome 操作、OBS 擷取）走 Supabase Realtime。
// 房號是隨機產生的長字串，只放在擷取網址裡，知道網址的人才收得到畫面。

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL?.trim();
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const remoteAvailable = Boolean(SUPABASE_URL && SUPABASE_KEY);

const ROOM_PATTERN = /^[a-f0-9]{32}$/;

export function parseRoom(value) {
    return ROOM_PATTERN.test(value || '') ? value : null;
}

export function createRoom() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function openLocalLink(onMessage) {
    if (typeof BroadcastChannel !== 'function') return { send() {} };
    const channel = new BroadcastChannel('gacha_obs_v1');
    channel.onmessage = ({ data }) => { if (data?.type) onMessage(data); };
    return { send: (msg) => channel.postMessage(msg) };
}

// onStatus: 'connecting' | 'online' | 'error'
export async function openRemoteLink(room, onMessage, onStatus) {
    onStatus('connecting');
    const { RealtimeClient } = await import('@supabase/realtime-js');
    // worker: 分頁在背景時，瀏覽器會放慢計時器；心跳放在 Worker 才不會被伺服器斷線
    const client = new RealtimeClient(`${SUPABASE_URL}/realtime/v1`, {
        params: { apikey: SUPABASE_KEY },
        worker: true
    });
    let online = false;
    const channel = client.channel(`gacha_obs_${room}`, { config: { broadcast: { self: false } } });
    channel
        .on('broadcast', { event: 'msg' }, ({ payload }) => { if (payload?.type) onMessage(payload); })
        .subscribe((status) => {
            online = status === 'SUBSCRIBED';
            onStatus(online ? 'online' : 'error');
        });
    return {
        send(msg) {
            if (online) channel.send({ type: 'broadcast', event: 'msg', payload: msg });
        }
    };
}
