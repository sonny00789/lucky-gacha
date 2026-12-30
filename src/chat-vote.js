// 開放討論的聊天室計票：把 Twitch／YouTube 的留言統一成 { userId, name, text, at }。
// 兩種連線都回傳 { drain, close }。drain(cutoff) 會等截止前送出、還在路上的留言，回傳這場有沒有讀完整；
// cutoff 是平台時間，不知道時傳 null。等待上限由呼叫端決定（時間到會 close）。

const TWITCH_JOIN_TIMEOUT_MS = 10000;
const TWITCH_PING_MS = 30000;
const TWITCH_SILENT_MS = 100000; // 分頁在背景時計時器最慢 60 秒一次
const TWITCH_SETTLE_MS = 1500;
const YT_MIN_POLL_MS = 3500;
const YT_SETTLE_MS = 2000; // 留言送出後，過一下才會出現在 API
const YT_RETRY_MS = 1500;
const YT_PAGE_SIZE = 2000;
const YT_API = 'https://www.googleapis.com/youtube/v3';

// 整則留言只有數字才算票：1、#1、１、1️⃣、🔟。看不見的字元（Twitch 外掛用來重複發言）先去掉。
// 不用 NFKC 正規化，否則「1²」會變成 12
export function parseVoteNumber(text) {
    const clean = String(text ?? '')
        .replace(/[\u200B-\u200D\u2060\uFE0F\uFEFF\u20E3\u{E0000}-\u{E007F}]/gu, '')
        .replace(/[０-９＃]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
        .trim()
        .replace(/^(#?\s*)🔟$/u, '$110');
    const match = clean.match(/^#?\s*0*([1-9]\d*)$/);
    return match ? Number(match[1]) : 0;
}

export function parseTwitchIrcTags(rawTagStr) {
    const tags = {};
    if (!rawTagStr) return tags;
    rawTagStr.split(';').forEach((pair) => {
        const eqIdx = pair.indexOf('=');
        if (eqIdx === -1) return;
        const k = pair.slice(0, eqIdx);
        const v = pair.slice(eqIdx + 1).replace(/\\s/g, ' ').replace(/\\:/g, ';').replace(/\\\\/g, '\\');
        tags[k] = v;
    });
    return tags;
}

export function openTwitchChat(channel, { onReady, onMessage, onDown, onFail }) {
    let ws = null;
    let closed = false;
    let everJoined = false;
    let online = false;
    let hadGap = false; // 斷線期間的留言補不回來
    let attempt = 0;
    let retryTimer = null;

    const connect = () => {
        let joined = false;
        let lastDataAt = Date.now();
        const socket = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
        ws = socket;
        // 頻道不存在時 Twitch 不會回任何錯誤，只能靠逾時判斷
        const joinTimer = setTimeout(() => socket.close(), TWITCH_JOIN_TIMEOUT_MS);
        const pingTimer = setInterval(() => {
            if (Date.now() - lastDataAt > TWITCH_SILENT_MS) socket.close();
            else if (joined) socket.send('PING :gacha');
        }, TWITCH_PING_MS);

        socket.onopen = () => {
            socket.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
            socket.send('PASS SCHMOOPIIE');
            socket.send(`NICK justinfan${Math.floor(10000 + Math.random() * 89999)}`);
            socket.send(`JOIN #${channel}`);
        };
        socket.onmessage = ({ data }) => {
            if (closed) return;
            lastDataAt = Date.now();
            String(data || '').split('\r\n').forEach((line) => {
                if (line.startsWith('PING')) { socket.send(line.replace('PING', 'PONG')); return; }
                const [, rawTags = '', command = '', rest = ''] = line.match(/^(?:@(\S+) )?(?::\S+ )?(\S+) ?(.*)$/) || [];
                if (command === 'RECONNECT') { socket.close(); return; }
                if (!joined && (command === 'ROOMSTATE' || command === '366')) {
                    joined = true;
                    everJoined = true;
                    online = true;
                    attempt = 0;
                    clearTimeout(joinTimer);
                    onReady();
                    return;
                }
                if (command !== 'PRIVMSG') return;
                const tags = parseTwitchIrcTags(rawTags);
                const text = rest.slice(rest.indexOf(' :') + 2);
                const userId = tags['user-id'];
                if (userId) onMessage({ userId, name: tags['display-name'] || 'Twitch 觀眾', text, at: Number(tags['tmi-sent-ts']) || Date.now() });
            });
        };
        socket.onclose = () => {
            clearTimeout(joinTimer);
            clearInterval(pingTimer);
            if (closed || ws !== socket) return;
            online = false;
            hadGap ||= everJoined;
            if (!everJoined) {
                closed = true;
                onFail('連不到這個 Twitch 聊天室，請檢查頻道網址或稍後再試');
                return;
            }
            onDown();
            retryTimer = setTimeout(connect, Math.min(30000, 1000 * 2 ** attempt++));
        };
    };
    connect();

    return {
        async drain() {
            if (online) await new Promise((resolve) => setTimeout(resolve, TWITCH_SETTLE_MS));
            return online && !hadGap;
        },
        close() {
            closed = true;
            clearTimeout(retryTimer);
            ws?.close();
        }
    };
}

function describeYoutubeError(status, reason) {
    if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') return '這把 YouTube 金鑰今天的額度用完了，請換一把金鑰或明天再試';
    if (reason === 'liveChatEnded' || reason === 'liveChatNotFound') return '這場直播的聊天室已經結束';
    if (reason === 'liveChatDisabled') return '這場直播沒有開放聊天室';
    if (status === 400 || status === 401 || status === 403) return 'YouTube 金鑰無法使用，請檢查有沒有貼錯';
    return '讀不到 YouTube 聊天室，請稍後再試';
}

export function openYoutubeChat(videoId, apiKey, { onReady, onMessage, onDown, onFail }) {
    let closed = false;
    let draining = false;
    let chatId = null;
    let pageToken = null;
    let timer = null;
    let inFlight = null;
    let failures = 0;
    let nextReadAt = 0;
    const aborter = new AbortController();

    const api = async (path, params) => {
        const res = await fetch(`${YT_API}/${path}?${new URLSearchParams({ ...params, key: apiKey })}`, { signal: aborter.signal });
        if (res.ok) return res.json();
        const reason = (await res.json().catch(() => null))?.error?.errors?.[0]?.reason;
        const transient = res.status >= 500 || res.status === 429 || reason === 'rateLimitExceeded' || reason === 'userRateLimitExceeded';
        throw Object.assign(new Error(describeYoutubeError(res.status, reason)), { fatal: !transient });
    };

    const readPage = async () => {
        const params = { part: 'snippet,authorDetails', liveChatId: chatId, maxResults: String(YT_PAGE_SIZE) };
        if (pageToken) params.pageToken = pageToken;
        const data = await api('liveChat/messages', params);
        pageToken = data.nextPageToken || pageToken;
        nextReadAt = Date.now() + (Number(data.pollingIntervalMillis) || 5000);
        return data;
    };

    const readVotes = async () => {
        const data = await readPage();
        if (closed) return data;
        (data.items || []).forEach(({ snippet = {}, authorDetails = {} }) => {
            const text = snippet.type === 'textMessageEvent'
                ? snippet.textMessageDetails?.messageText
                : snippet.superChatDetails?.userComment;
            const userId = authorDetails.channelId || snippet.authorChannelId;
            if (text && userId) onMessage({ userId, name: authorDetails.displayName || 'YouTube 觀眾', text, at: Date.parse(snippet.publishedAt) || Date.now() });
        });
        return data;
    };

    const schedule = (ms) => { timer = setTimeout(poll, ms); };
    const nextDelay = () => Math.max(YT_MIN_POLL_MS, nextReadAt - Date.now());

    async function poll() {
        inFlight = readVotes();
        try {
            await inFlight;
            if (closed || draining) return;
            if (failures) { failures = 0; onReady(); }
            schedule(nextDelay());
        } catch (err) {
            if (closed || draining) return;
            if (err.fatal) { closed = true; onFail(err.message); return; }
            // 讀取進度還在，恢復後會接著讀，不會漏票
            onDown();
            schedule(Math.min(30000, YT_MIN_POLL_MS * 2 ** failures++));
        }
    }

    (async () => {
        try {
            const video = await api('videos', { part: 'liveStreamingDetails', id: videoId });
            if (closed) return;
            chatId = video.items?.[0]?.liveStreamingDetails?.activeLiveChatId;
            if (!chatId) throw new Error('找不到進行中的直播聊天室（請確認直播已開始）');
            await readPage(); // 開始前的舊留言不算票，只取讀取位置
            if (closed) return;
            onReady();
            schedule(nextDelay());
        } catch (err) {
            if (closed) return;
            closed = true;
            onFail(err instanceof TypeError ? '網路連線有問題，請稍後再試' : err.message);
        }
    })();

    return {
        async drain(cutoff) {
            const drainAt = Date.now();
            draining = true;
            clearTimeout(timer);
            await inFlight?.catch(() => {});
            while (!closed) {
                await new Promise((resolve) => setTimeout(resolve, Math.max(0, nextReadAt - Date.now())));
                if (closed) break;
                const readAt = Date.now();
                try {
                    const { items = [] } = await readVotes();
                    // 讀到截止後的留言，或截止一小段時間後再讀已沒有更多，才算讀完
                    if (cutoff && items.some(({ snippet }) => Date.parse(snippet?.publishedAt) > cutoff)) return true;
                    if (readAt - drainAt >= YT_SETTLE_MS && items.length < YT_PAGE_SIZE) return true;
                } catch (err) {
                    if (err.fatal) return false;
                    nextReadAt = Date.now() + YT_RETRY_MS;
                }
            }
            return false;
        },
        close() {
            closed = true;
            clearTimeout(timer);
            aborter.abort();
        }
    };
}
