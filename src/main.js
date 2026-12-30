import './style.css';
import { createRoom, openLocalLink, openRemoteLink, parseRoom, remoteAvailable } from './obs-link.js';
import { openTwitchChat, openYoutubeChat, parseTwitchIrcTags, parseVoteNumber } from './chat-vote.js';

const isObsView = document.documentElement.classList.contains('obs-view');
const obsPageUrl = location.origin + location.pathname;

const PRESETS = {
    lunch: ['日式厚切豬排丼', '濃郁豚骨拉麵', '泰式打拋豬飯', '炙燒鮭魚親子丼', '起司牛肉漢堡', '韓式泡菜豆腐鍋', '松露奶油燉飯', '鮮蝦紅油抄手'],
    fortune: ['大吉：心想事成，好運連連', '吉：貴人相助，順心如意', '財運：意外小確幸降臨', '元氣：喝杯喜歡的飲料充電吧', '人緣：保持微笑，好事自然發生', '悠閒：今晚準時休息放鬆'],
    prize: ['頭獎：雙人下午茶兌換券', '二獎：任選飲料免費升級大杯', '三獎：免做家事或免跑腿一次', '四獎：指定對象誇獎你 30 秒', '五獎：獲得神秘零食包', '特別獎：再免費多轉一顆！']
};

const CAPSULE_PALETTE = [
    { name: 'coral',  hex: '#F43F5E', gradient: 'linear-gradient(180deg, #FB7185 0%, #E11D48 100%)' },
    { name: 'sky',    hex: '#0EA5E9', gradient: 'linear-gradient(180deg, #38BDF8 0%, #0284C7 100%)' },
    { name: 'amber',  hex: '#F59E0B', gradient: 'linear-gradient(180deg, #FBBF24 0%, #D97706 100%)' },
    { name: 'mint',   hex: '#10B981', gradient: 'linear-gradient(180deg, #34D399 0%, #059669 100%)' },
    { name: 'violet', hex: '#8B5CF6', gradient: 'linear-gradient(180deg, #A78BFA 0%, #7C3AED 100%)' },
    { name: 'pink',   hex: '#EC4899', gradient: 'linear-gradient(180deg, #F472B6 0%, #DB2777 100%)' }
];

const SAMPLE_SUPER_CHATS = [
    { author: '小籠包愛好者', amount: 'NT$ 150', message: '台主今天操作太神啦！請問晚上會加開嗎？幫我抽個好運氣！', tierColor: '#0EA5E9' },
    { author: '珍珠半糖微冰', amount: 'NT$ 300', message: '支持台主買新麥克風！從去年追台到現在每天都很開心～', tierColor: '#F59E0B' },
    { author: '夜貓子工程師', amount: 'NT$ 750', message: '加班配台主的直播最療癒了，祝大家今晚都歐氣滿滿！', tierColor: '#F43F5E' },
    { author: '柴犬散步中', amount: 'NT$ 75', message: '第一次斗內 Super Chat！求台主念我的名字哈哈', tierColor: '#10B981' },
    { author: '台北阿明', amount: 'NT$ 1,500', message: '感謝台主每週用心準備企劃，這筆請團隊喝下午茶！', tierColor: '#8B5CF6' },
    { author: '草莓大福', amount: 'NT$ 300', message: '剛下班就趕上直播了！希望能抽中今天的限定互動扭蛋✨', tierColor: '#EC4899' }
];

const CHAMBER_POSITIONS = [
    { left: 6,   bottom: 4,  rot: -18 },
    { left: 60,  bottom: 2,  rot: 22 },
    { left: 114, bottom: 5,  rot: -10 },
    { left: 168, bottom: 3,  rot: 28 },
    { left: 220, bottom: 4,  rot: -24 },
    { left: 26,  bottom: 50, rot: 32 },
    { left: 84,  bottom: 52, rot: -15 },
    { left: 142, bottom: 49, rot: 12 },
    { left: 198, bottom: 51, rot: -28 },
    { left: 52,  bottom: 96, rot: 19 },
    { left: 112, bottom: 98, rot: -8 },
    { left: 170, bottom: 95, rot: 24 }
];

const state = {
    appMode: 'normal',
    allItems: [...PRESETS.lunch],
    availablePool: [...PRESETS.lunch],
    itemColors: {},
    history: [],
    historySort: 'newest',
    removeAfterDraw: true,
    soundEnabled: true,
    machineStyle: 'classic',
    theme: 'red',
    marquee: { subTitle: 'LUCKY GACHA', mainTitle: '今日幸運扭蛋' },
    ytConfig: {
        platform: 'youtube',
        videoUrlOrId: '',
        apiKey: '',
        twitchChannel: '',
        ecpayUrl: '',
        currency: 'TWD',
        minAmount: 0,
        amountMode: 'flat',
        maxBallsPerSc: 10,
        foreignCurrencyMode: 'convert',
        durationMinutes: 0,
        allowDuplicateUser: true
    },
    ytLive: {
        isConnected: false,
        activePlatform: null,
        isInitialPoll: true,
        isExpired: false,
        endTime: null,
        countdownTimer: null,
        liveChatId: null,
        nextPageToken: null,
        pollTimer: null,
        twitchWs: null,
        ecpayId: null,
        ecpayWs: null,
        ecpayPingTimer: null,
        ecpayReconnectTimer: null,
        ecpayReconnectAttempt: 0,
        ecpayOnline: false,
        ecpayLastFrameAt: 0,
        seenMessageIds: {}
    },
    ytPool: [],
    ytHistory: [],
    currentDrawnSuperChat: null,
    activeMarqueeField: 'main',
    isSpinning: false,
    hasDroppedCapsule: false,
    currentDrawnItem: null,
    currentDrawnIndex: -1,
    currentCapsuleColor: CAPSULE_PALETTE[0],
    isCapsuleOpened: false,
    isRevealOpen: false,
    drawnAt: null,
    extendedIdeas: [],
    drawnWasRemoved: false, // 抽中的這顆已不在蛋艙
    vote: {
        isOpen: false,
        live: false,
        status: 'idle', // idle | connecting | voting | closing | ended
        isDown: false,
        isIncomplete: false, // 有留言沒讀到（斷線、結束時讀不完）
        options: [], // { text, count }
        lastVote: null, // { name, number, text }
        endsAt: null
    },
    crankAngle: 0,
    isBulkEditing: false
};

if (!isObsView) window.__gachaState = state;

// --- OBS 同步：操作頁（op）送出畫面狀態，擷取頁（capture）定時問候並核對版本，漏掉的更新會自動補上 ---
const OBS_ROOM_KEY = 'gacha_obs_room';
const OBS_REMOTE_KEY = 'gacha_obs_remote';
const OBS_SEEN_KEY = 'gacha_obs_connected_at';
const OBS_NOTICE_QUIET_MS = 30 * 60 * 1000;
const CAPTURE_TIMEOUT_MS = 75000; // 擷取視窗在背景時計時器最慢 60 秒一次
const obsSelfId = Math.random().toString(36).slice(2, 12);

let obsSyncQueued = false;
let obsFx;
let obsRev = 0;
let obsActiveAt = Date.now();
let obsLastState = null;
let obsLocal = null;
let obsRemote = null;
let obsRemoteStatus = 'off';
const obsCaptures = new Map(); // id -> { via, at }
const otherOpTabs = new Set();

function syncObs(fx) {
    if (!obsLocal || isObsView) return;
    if (fx) obsFx = fx;
    if (obsSyncQueued) return;
    obsSyncQueued = true;
    queueMicrotask(() => {
        const { appMode, allItems, availablePool, ytPool, itemColors, removeAfterDraw, machineStyle, theme,
            marquee, hasDroppedCapsule, isCapsuleOpened, currentDrawnItem, currentDrawnSuperChat,
            currentCapsuleColor, isRevealOpen, drawnAt, extendedIdeas, ytLive } = state;
        const showResult = isRevealOpen && isCapsuleOpened;
        let obsSuperChat = null;
        if (currentDrawnSuperChat) {
            const { id, author, amount, message, sourceLabel, isSticker } = currentDrawnSuperChat;
            obsSuperChat = showResult ? { id, author, amount, message, sourceLabel, isSticker } : { id };
        }
        obsLastState = {
            type: 'state',
            room: localStorageGet(OBS_ROOM_KEY),
            opId: obsSelfId,
            rev: ++obsRev,
            snapshot: {
                appMode, allItems, availablePool, itemColors, removeAfterDraw, machineStyle, theme,
                marquee: { subTitle: marquee.subTitle, mainTitle: marquee.mainTitle },
                ytPool: ytPool.map(({ id }) => ({ id })),
                hasDroppedCapsule,
                isCapsuleOpened,
                isRevealOpen,
                drawnAt,
                extendedIdeas: showResult ? extendedIdeas : [],
                currentDrawnItem: appMode === 'normal' ? currentDrawnItem : null,
                currentDrawnSuperChat: obsSuperChat,
                currentCapsuleColor: { gradient: currentCapsuleColor.gradient },
                ytLive: { isConnected: Boolean(ytLive.isConnected) },
                vote: state.vote.isOpen ? state.vote : { isOpen: false }
            }
        };
        const msg = { ...obsLastState, activeAt: obsActiveAt, sentAt: Date.now(), fx: obsFx };
        clearTimeout(voteSyncTimer);
        voteSyncTimer = null;
        obsSyncQueued = false;
        obsFx = undefined;
        obsLocal.send(msg);
        if ([...obsCaptures.values()].some((c) => c.via === 'remote')) obsRemote?.send(msg);
    });
}

function localStorageGet(key) {
    try { return localStorage.getItem(key); } catch { return null; }
}

function getObsRoom() {
    const saved = parseRoom(localStorageGet(OBS_ROOM_KEY));
    if (saved) return saved;
    const room = createRoom();
    try { localStorage.setItem(OBS_ROOM_KEY, room); } catch {}
    syncObs();
    return room;
}

function onObsOpMessage(msg, via) {
    const reply = via === 'remote' ? obsRemote : obsLocal;
    if (msg.type === 'hello') {
        if (msg.room && msg.room !== localStorageGet(OBS_ROOM_KEY)) return;
        obsCaptures.set(msg.captureId || 'legacy', { via, at: Date.now() });
        updateObsStatusUI();
        if (msg.opId === obsSelfId && msg.rev === obsRev) {
            reply?.send({ type: 'pong', room: msg.room, opId: obsSelfId, rev: obsRev, activeAt: obsActiveAt });
        } else if (obsLastState) {
            reply?.send({ ...obsLastState, activeAt: obsActiveAt, sentAt: Date.now() });
        }
    } else if (msg.type === 'bye') {
        // 正常關閉或切換場景，不算異常斷線
        obsCaptures.delete(msg.captureId);
        updateObsStatusUI();
    } else if (via === 'local' && msg.opId !== obsSelfId) {
        if (msg.type === 'op-hello' || msg.type === 'op-here') {
            otherOpTabs.add(msg.opId);
            if (msg.type === 'op-hello') obsLocal.send({ type: 'op-here', opId: obsSelfId });
        } else if (msg.type === 'op-bye') {
            otherOpTabs.delete(msg.opId);
        } else return;
        setNotice('tabs', otherOpTabs.size > 0 && { text: '這個瀏覽器開了不只一個扭蛋機分頁。OBS 會顯示最後操作的那一個，請只留一個分頁。' });
    }
}

function connectObsRemote() {
    if (!remoteAvailable || obsRemoteStatus !== 'off') return;
    obsRemoteStatus = 'connecting';
    openRemoteLink(getObsRoom(), (msg) => onObsOpMessage(msg, 'remote'), (status) => {
        obsRemoteStatus = status;
        updateObsStatusUI();
        if (status === 'online') queueMicrotask(() => obsRemote?.send({ type: 'op-hello', opId: obsSelfId }));
    }).then((link) => {
        obsRemote = link;
        link.send({ type: 'op-hello', opId: obsSelfId });
    }).catch(() => {
        obsRemoteStatus = 'off';
        updateObsStatusUI();
    });
}

function initObsOp() {
    obsLocal = openLocalLink((msg) => onObsOpMessage(msg, 'local'));
    obsLocal.send({ type: 'op-hello', opId: obsSelfId });
    if (localStorageGet(OBS_REMOTE_KEY)) connectObsRemote();
    ['pointerdown', 'keydown'].forEach((name) => document.addEventListener(name, () => { obsActiveAt = Date.now(); }, true));
    window.addEventListener('pagehide', () => obsLocal.send({ type: 'op-bye', opId: obsSelfId }));
    window.addEventListener('pageshow', (e) => { if (e.persisted) obsLocal.send({ type: 'op-hello', opId: obsSelfId }); });
    setInterval(() => {
        let lost = false;
        obsCaptures.forEach((c, id) => {
            if (Date.now() - c.at > CAPTURE_TIMEOUT_MS) { obsCaptures.delete(id); lost = true; }
        });
        if (lost && obsCaptures.size === 0) {
            setNotice('obs', { text: 'OBS 畫面沒有回應，直播上的扭蛋機可能停住了。請在 OBS 重新整理瀏覽器來源。' });
        }
        updateObsStatusUI();
    }, 5000);
}

function updateObsStatusUI() {
    const connected = obsCaptures.size > 0;
    if (connected) setNotice('obs', false);
    document.getElementById('obsStatusDot').classList.toggle('hidden', !connected);
    document.getElementById('obsSettingsBtn').title = connected ? 'OBS 擷取設定（畫面已連線）' : 'OBS 擷取設定';
    const line = document.getElementById('obsStatusLine');
    let text = '還沒偵測到 OBS 畫面。貼好擷取網址後，這裡會自動變成「已連線」。';
    if (connected) text = '✓ OBS 畫面已連線，可以開始操作';
    else if (!remoteAvailable || obsRemoteStatus === 'error') text = '連線服務暫時無法使用，請改用下方的方式二。';
    line.textContent = text;
    line.classList.toggle('bg-[#D1FAE5]', connected);
    line.classList.toggle('bg-[#FDE68A]', !connected);
}

// --- 常駐提醒：需要直播主處理的狀況，處理好或按 × 才會消失 ---
const notices = new Map();
const NOTICE_ORDER = ['live', 'currency', 'obs', 'tabs'];

function setNotice(key, notice) {
    if (notice) notices.set(key, notice);
    else if (!notices.delete(key)) return;
    renderNotice();
}

function currentNoticeKey() {
    return NOTICE_ORDER.find((key) => notices.has(key));
}

function renderNotice() {
    const notice = notices.get(currentNoticeKey());
    const bar = document.getElementById('noticeBar');
    bar.classList.toggle('hidden', !notice);
    bar.classList.toggle('flex', Boolean(notice));
    if (!notice) return;
    document.getElementById('noticeText').textContent = notice.text;
    const btn = document.getElementById('noticeActionBtn');
    btn.classList.toggle('hidden', !notice.action);
    btn.textContent = notice.actionLabel || '';
}

function runNoticeAction() {
    const { action } = notices.get(currentNoticeKey()) || {};
    dismissNotice();
    action?.();
}

function dismissNotice() {
    setNotice(currentNoticeKey(), false);
}

// 重新整理後不會自動連回直播平台，留個記號好提醒直播主
const LIVE_SESSION_KEY = 'gacha_live_platform';

function rememberLive(platform) {
    try {
        if (platform) sessionStorage.setItem(LIVE_SESSION_KEY, platform);
        else sessionStorage.removeItem(LIVE_SESSION_KEY);
    } catch {}
}

function remindLiveAfterReload() {
    let platform = null;
    try { platform = sessionStorage.getItem(LIVE_SESSION_KEY); } catch {}
    if (!platform || state.appMode !== 'ytSuperChat') return;
    state.ytConfig.platform = platform;
    noticeLiveLost('網頁重新整理後，贊助連線已中斷，新的贊助不會進來。');
}

function reconnectLive() {
    openYtConfigModal();
    toggleYtLiveConnection();
}

function noticeLiveLost(text) {
    setNotice('live', { text, actionLabel: '重新連線', action: reconnectLive });
}

function initObsView() {
    document.title = '扭蛋機擷取';
    document.querySelector('main').inert = true;
    const machine = document.getElementById('gachaMachine');
    const waiting = document.getElementById('obsWaiting');
    const revealModal = document.getElementById('revealModal');
    const revealCard = revealModal.firstElementChild;
    const voteModal = document.getElementById('voteModal');
    const voteCard = voteModal.firstElementChild;
    revealModal.inert = true;
    voteModal.inert = true;
    // Keep the card's 6px shadow inside the viewport, too.
    const getCardScale = (card, maxWidth) => Math.min(
        maxWidth / card.offsetWidth,
        innerWidth / (card.offsetWidth + 12),
        innerHeight / (card.offsetHeight + 12)
    );
    const fitReveal = () => {
        const maxWidth = machine.offsetWidth * Number(machine.parentElement.style.scale) * 0.96;
        if (revealCard.offsetHeight > 0) revealCard.style.scale = getCardScale(revealCard, maxWidth);
        if (!state.vote.isOpen || voteCard.offsetHeight === 0) return;
        // 選項超過 6 個時，一欄（不超出機台）和兩欄（可用整個畫面寬）哪個字大就用哪個；差不到一成時維持原樣，投票中才不會跳來跳去
        const wasTwoColumns = voteCard.classList.contains('two-columns');
        voteCard.classList.remove('two-columns');
        const oneColumn = getCardScale(voteCard, maxWidth);
        voteCard.classList.add('two-columns');
        const twoColumns = getCardScale(voteCard, innerWidth);
        const useTwoColumns = state.vote.options.length > 6 && twoColumns > oneColumn * (wasTwoColumns ? 0.9 : 1.1);
        voteCard.classList.toggle('two-columns', useTwoColumns);
        voteCard.style.scale = useTwoColumns ? twoColumns : oneColumn;
    };
    const fitMachine = () => {
        const scale = 0.88 * Math.min(innerWidth / machine.offsetWidth, innerHeight / machine.offsetHeight);
        machine.parentElement.style.scale = scale;
        fitReveal();
    };
    fitMachine();
    window.addEventListener('resize', fitMachine);
    const cardObserver = new ResizeObserver(fitReveal);
    cardObserver.observe(revealCard);
    cardObserver.observe(voteCard);
    setInterval(() => { if (state.vote.endsAt) renderVoteStatus(); }, 500);
    const room = parseRoom(new URLSearchParams(location.search).get('room'));
    const waitingText = waiting.firstElementChild;
    const showWaiting = (text) => {
        waitingText.textContent = text;
        waiting.classList.toggle('hidden', !text);
    };
    showWaiting(room
        ? '還沒連到操作頁：請打開扭蛋機網頁，並讓分頁開著'
        : '還沒連到操作頁：請在扭蛋機網頁按上方的「OBS」，重新複製擷取網址');

    const applyState = (data) => {
        const { ytLive, vote = { isOpen: false }, ...snapshot } = data.snapshot;
        const { isRevealOpen: wasOpen, isCapsuleOpened: wasCracked, drawnAt, extendedIdeas } = state;
        Object.assign(state, snapshot, { vote });
        // 兩台電腦的時鐘可能不同，截止時間換成這台的時間
        if (vote.endsAt && data.sentAt) vote.endsAt += Date.now() - data.sentAt;
        if (!vote.isOpen) {
            toggleVoteModal(false);
            voteCard.classList.remove('two-columns');
        }
        state.ytLive.isConnected = ytLive.isConnected;
        applyMachineAppearance();
        renderMarqueeBoard();
        updateUIControls();
        if (data.fx === 'spin') animateMachineSpin();
        renderChamberCapsules(data.fx === 'mix' || data.fx === 'spin');
        if (data.fx === 'drop') animateCapsuleDrop();
        else renderChuteCapsule();
        if (state.isRevealOpen) {
            const newReveal = !wasOpen || drawnAt !== state.drawnAt;
            if (newReveal) renderClosedCapsule();
            if (state.isCapsuleOpened && (newReveal || !wasCracked)) {
                if (newReveal) fitReveal();
                renderCrackedCapsule();
            } else if (state.isCapsuleOpened && !revealPaperTimer &&
                JSON.stringify(extendedIdeas) !== JSON.stringify(state.extendedIdeas)) {
                renderExtendedIdeas(state.extendedIdeas);
            }
        } else if (wasOpen) {
            hideRevealModal();
        }
        if (vote.isOpen) {
            renderVote();
            toggleVoteModal(true);
        }
        fitMachine();
    };

    // 串上時提醒一次。斷線重連或切換場景（來源會重新載入）不重複跳，離線超過 30 分鐘才再提醒
    const connectedBox = document.getElementById('obsConnected');
    connectedBox.addEventListener('animationend', () => connectedBox.classList.add('hidden'));
    const markConnected = () => {
        const lastSeen = Number(localStorageGet(OBS_SEEN_KEY)) || 0;
        try { localStorage.setItem(OBS_SEEN_KEY, String(Date.now())); } catch {}
        if (Date.now() - lastSeen > OBS_NOTICE_QUIET_MS && !state.isRevealOpen) connectedBox.classList.remove('hidden');
    };

    // 目前跟隨的操作頁；同時開了多個時，跟隨最後操作的那一個
    let op = null;
    let remote = null;
    let localAt = 0;
    const opTimeout = () => (Date.now() - localAt < 15000 ? 15000 : 50000);
    const sayHello = (link) => link?.send({ type: 'hello', room, captureId: obsSelfId, opId: op?.id, rev: op?.rev });
    const onMessage = (msg, via) => {
        if (msg.type === 'op-hello') { sayHello(via === 'local' ? obsLocal : remote); return; }
        if (msg.type !== 'state' && msg.type !== 'pong') return;
        if (room && msg.room !== room) return;
        const now = Date.now();
        const isCurrent = op?.id === msg.opId;
        if (op && !isCurrent && now - op.at < opTimeout() && msg.activeAt <= op.activeAt) return;
        if (via === 'local') localAt = now;
        if (msg.type === 'pong') {
            if (!isCurrent) return;
            op.at = now;
            op.activeAt = msg.activeAt;
        } else {
            const isNew = !isCurrent || !(msg.rev <= op.rev);
            op = { id: msg.opId, rev: isNew ? msg.rev : op.rev, activeAt: msg.activeAt, at: now };
            if (isNew) applyState(msg);
        }
        showWaiting('');
        markConnected();
        // 開蛋結果優先，提醒讓位
        if (state.isRevealOpen) connectedBox.classList.add('hidden');
    };

    obsLocal = openLocalLink((msg) => onMessage(msg, 'local'));
    sayHello(obsLocal);
    if (room && remoteAvailable) {
        const connect = () => openRemoteLink(room, (msg) => onMessage(msg, 'remote'), (status) => {
            if (status === 'online') queueMicrotask(() => sayHello(remote));
        }).then((link) => {
            remote = link;
            sayHello(remote);
        }).catch(() => setTimeout(connect, 5000));
        connect();
    }
    let tick = 0;
    setInterval(() => {
        tick++;
        sayHello(obsLocal);
        // 同一個瀏覽器已經連上時，不必再走網路
        if (Date.now() - localAt > 12000 && tick % 4 === 0) sayHello(remote);
        if (op && Date.now() - op.at > opTimeout()) showWaiting('與操作頁斷線，正在自動重新連線…');
    }, 5000);
    window.addEventListener('pagehide', () => [obsLocal, remote].forEach((link) => link?.send({ type: 'bye', captureId: obsSelfId })));
}

// --- 前導 LOGO 影片控制（預設有聲，瀏覽器阻擋時自動靜音起播、點擊恢復聲音） ---
let introDismissed = false;
let introSafetyTimer = null;

function dismissIntro() {
    if (introDismissed) return;
    introDismissed = true;
    if (introSafetyTimer) {
        clearTimeout(introSafetyTimer);
        introSafetyTimer = null;
    }
    const overlay = document.getElementById('introOverlay');
    const videoEl = document.getElementById('introVideo');
    if (videoEl) {
        try { videoEl.pause(); } catch {}
    }
    if (overlay) {
        overlay.classList.remove('opacity-100');
        overlay.classList.add('opacity-0', 'pointer-events-none');
        setTimeout(() => {
            overlay.classList.add('hidden');
            maybeShowFirstTimeTutorial();
        }, 500);
    } else {
        maybeShowFirstTimeTutorial();
    }
}

function unmuteIntroIfNeeded() {
    const videoEl = document.getElementById('introVideo');
    if (videoEl && videoEl.muted) {
        videoEl.muted = false;
    }
}

function initIntroVideo() {
    const videoEl = document.getElementById('introVideo');
    if (!videoEl) {
        maybeShowFirstTimeTutorial();
        return;
    }
    videoEl.addEventListener('ended', dismissIntro);
    videoEl.addEventListener('error', dismissIntro);
    videoEl.muted = false;
    videoEl.play().catch(() => {
        videoEl.muted = true;
        videoEl.play().catch(() => dismissIntro());
    });
    introSafetyTimer = setTimeout(dismissIntro, 12000);
}

function maybeShowFirstTimeTutorial() {
    try {
        if (!localStorage.getItem('gacha_tutorial_seen_v2')) {
            setTimeout(() => openTutorialModal(0, true), 180);
        }
    } catch {}
}

// --- 公司介紹彈窗 ---
function openCompanyModal() {
    const m = document.getElementById('companyModal');
    if (!m) return;
    m.classList.remove('hidden');
    m.classList.add('flex');
}

function closeCompanyModal() {
    const m = document.getElementById('companyModal');
    if (!m) return;
    m.classList.add('hidden');
    m.classList.remove('flex');
}

async function copyText(text, btn, successMessage) {
    try {
        await navigator.clipboard.writeText(text);
    } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try {
            if (!document.execCommand('copy')) throw new Error();
        } catch {
            showToast('無法複製，請手動選取文字後複製');
            return;
        } finally {
            ta.remove();
        }
    }
    if (btn) {
        btn.textContent = '已複製';
        setTimeout(() => { btn.textContent = '複製'; }, 1800);
    }
    showToast(successMessage);
}

function copyCompanyEmail() {
    const email = 'contact@caeloradigital.com';
    return copyText(email, document.getElementById('copyCompanyEmailBtn'), `已複製聯絡信箱 ${email}`);
}

function openObsModal() {
    document.getElementById('obsCaptureUrl').value = `${obsPageUrl}?obs&room=${getObsRoom()}`;
    updateObsStatusUI();
    const modal = document.getElementById('obsModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeObsModal() {
    const modal = document.getElementById('obsModal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

function copyObsUrl(id, btn) {
    if (id === 'obsCaptureUrl') {
        try { localStorage.setItem(OBS_REMOTE_KEY, '1'); } catch {}
        connectObsRemote();
    }
    return copyText(document.getElementById(id).value, btn, '已複製網址');
}

let obsCaptureWindow;

function openObsCaptureWindow() {
    if (obsCaptureWindow && !obsCaptureWindow.closed) {
        obsCaptureWindow.focus();
        return;
    }
    obsCaptureWindow = window.open(obsPageUrl + '?obs=green', 'gachaObsCapture', 'popup,width=480,height=820');
    if (!obsCaptureWindow) showToast('擷取視窗遭瀏覽器阻擋，請允許這個網站開啟彈出式視窗');
}

function getActivePool() {
    return state.appMode === 'ytSuperChat' ? state.ytPool : state.availablePool;
}

function getActiveHistory() {
    return state.appMode === 'ytSuperChat' ? state.ytHistory : state.history;
}

function syncItemColors() {
    state.allItems.forEach((item, idx) => {
        if (typeof state.itemColors[item] !== 'number') state.itemColors[item] = idx % CAPSULE_PALETTE.length;
    });
    state.availablePool.forEach((item, idx) => {
        if (typeof state.itemColors[item] !== 'number') state.itemColors[item] = idx % CAPSULE_PALETTE.length;
    });
    state.ytPool.forEach((entry, idx) => {
        if (entry && entry.id && typeof state.itemColors[entry.id] !== 'number') state.itemColors[entry.id] = idx % CAPSULE_PALETTE.length;
    });
}

// 抽掉的贊助不會再用到顏色，不清掉會一直累積在存檔和 OBS 同步資料裡
function pruneItemColors() {
    const used = new Set([...state.allItems, ...state.availablePool, ...state.ytPool.map((entry) => entry?.id)]);
    Object.keys(state.itemColors).forEach((key) => { if (!used.has(key)) delete state.itemColors[key]; });
}

function getCapsuleColorForItem(itemOrId, fallbackIdx = 0) {
    if (itemOrId && typeof state.itemColors[itemOrId] === 'number') {
        return CAPSULE_PALETTE[state.itemColors[itemOrId] % CAPSULE_PALETTE.length];
    }
    return CAPSULE_PALETTE[fallbackIdx % CAPSULE_PALETTE.length];
}

// --- Web Audio 音效系統（乾淨單次解鎖，不佔用 iOS/macOS 鎖屏媒體控制列） ---
let audioCtx = null;
let audioUnlocked = false;

function unlockWebAudio() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtx) audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') {
            audioCtx.resume().catch(() => {});
        }
        if (!audioUnlocked && audioCtx) {
            const buf = audioCtx.createBuffer(1, 1, 22050);
            const src = audioCtx.createBufferSource();
            src.buffer = buf;
            src.connect(audioCtx.destination);
            src.start(0);
            audioUnlocked = true;
        }
    } catch {}
}

['touchstart', 'pointerdown', 'click'].forEach((evtName) => {
    document.addEventListener(evtName, () => {
        if (state.soundEnabled) unlockWebAudio();
    }, { passive: true });
});

function createNoiseBuffer(ctx, duration) {
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
}

function playTone(type) {
    if (isObsView || !state.soundEnabled) return;
    try {
        unlockWebAudio();
        if (!audioCtx) return;
        const now = audioCtx.currentTime;
        if (type === 'crank') {
            for (let i = 0; i < 6; i++) {
                const t = now + i * 0.095 + (i % 2 === 1 ? 0.008 : 0);
                const noise = audioCtx.createBufferSource();
                noise.buffer = createNoiseBuffer(audioCtx, 0.026);
                const filter = audioCtx.createBiquadFilter();
                filter.type = 'bandpass'; filter.frequency.setValueAtTime(2150 + (i % 2) * 180, t); filter.Q.setValueAtTime(3.4, t);
                const nGain = audioCtx.createGain();
                nGain.gain.setValueAtTime(0.001, t); nGain.gain.linearRampToValueAtTime(0.50, t + 0.0016); nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.024);
                noise.connect(filter); filter.connect(nGain); nGain.connect(audioCtx.destination);
                noise.start(t); noise.stop(t + 0.026);

                const ping = audioCtx.createOscillator(), pGain = audioCtx.createGain();
                ping.type = 'triangle'; ping.frequency.setValueAtTime(980 + (i % 2) * 95, t); ping.frequency.exponentialRampToValueAtTime(320, t + 0.022);
                pGain.gain.setValueAtTime(0.30, t); pGain.gain.exponentialRampToValueAtTime(0.001, t + 0.024);
                ping.connect(pGain); pGain.connect(audioCtx.destination); ping.start(t); ping.stop(t + 0.026);

                const thud = audioCtx.createOscillator(), tGain = audioCtx.createGain();
                thud.type = 'sine'; thud.frequency.setValueAtTime(220 + (i % 2) * 18, t); thud.frequency.exponentialRampToValueAtTime(78, t + 0.030);
                tGain.gain.setValueAtTime(0.34, t); tGain.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
                thud.connect(tGain); tGain.connect(audioCtx.destination); thud.start(t); thud.stop(t + 0.034);
            }
        } else if (type === 'drop') {
            [
                { delay: 0.00, centerFreq: 1320, bodyFreq: 165, vol: 0.61, dur: 0.044 },
                { delay: 0.11, centerFreq: 1480, bodyFreq: 185, vol: 0.41, dur: 0.035 },
                { delay: 0.19, centerFreq: 1620, bodyFreq: 205, vol: 0.22, dur: 0.028 }
            ].forEach((imp) => {
                const t = now + imp.delay;
                const hitNoise = audioCtx.createBufferSource(); hitNoise.buffer = createNoiseBuffer(audioCtx, imp.dur);
                const bpFilter = audioCtx.createBiquadFilter(); bpFilter.type = 'bandpass'; bpFilter.frequency.setValueAtTime(imp.centerFreq, t); bpFilter.Q.setValueAtTime(3.6, t);
                const hitGain = audioCtx.createGain(); hitGain.gain.setValueAtTime(0.001, t); hitGain.gain.linearRampToValueAtTime(imp.vol, t + 0.0015); hitGain.gain.exponentialRampToValueAtTime(0.001, t + imp.dur);
                hitNoise.connect(bpFilter); bpFilter.connect(hitGain); hitGain.connect(audioCtx.destination); hitNoise.start(t); hitNoise.stop(t + imp.dur + 0.005);

                const bodyOsc = audioCtx.createOscillator(), bodyGain = audioCtx.createGain();
                bodyOsc.type = 'triangle'; bodyOsc.frequency.setValueAtTime(imp.bodyFreq, t); bodyOsc.frequency.exponentialRampToValueAtTime(78, t + 0.026);
                bodyGain.gain.setValueAtTime(imp.vol * 0.72, t); bodyGain.gain.exponentialRampToValueAtTime(0.001, t + 0.028);
                bodyOsc.connect(bodyGain); bodyGain.connect(audioCtx.destination); bodyOsc.start(t); bodyOsc.stop(t + 0.03);
            });
        } else if (type === 'pop') {
            const snapNoise = audioCtx.createBufferSource(); snapNoise.buffer = createNoiseBuffer(audioCtx, 0.038);
            const snapFilter = audioCtx.createBiquadFilter(); snapFilter.type = 'bandpass'; snapFilter.frequency.setValueAtTime(980, now); snapFilter.Q.setValueAtTime(1.8, now);
            const snapGain = audioCtx.createGain(); snapGain.gain.setValueAtTime(0.001, now); snapGain.gain.linearRampToValueAtTime(0.265, now + 0.003); snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
            snapNoise.connect(snapFilter); snapFilter.connect(snapGain); snapGain.connect(audioCtx.destination); snapNoise.start(now); snapNoise.stop(now + 0.04);

            const masterFilter = audioCtx.createBiquadFilter(); masterFilter.type = 'lowpass'; masterFilter.frequency.setValueAtTime(1450, now); masterFilter.Q.setValueAtTime(0.7, now); masterFilter.connect(audioCtx.destination);
            [
                { freqs: [392.00], delay: 0.03, dur: 0.22, vol: 0.16 },
                { freqs: [493.88], delay: 0.10, dur: 0.22, vol: 0.17 },
                { freqs: [587.33], delay: 0.17, dur: 0.24, vol: 0.18 },
                { freqs: [739.99, 880.00], delay: 0.25, dur: 0.52, vol: 0.142 }
            ].forEach((step) => {
                const startTime = now + step.delay;
                step.freqs.forEach((freq, fIdx) => {
                    const mainOsc = audioCtx.createOscillator(), mainGain = audioCtx.createGain();
                    mainOsc.type = 'triangle'; mainOsc.frequency.setValueAtTime(freq, startTime);
                    const noteVol = fIdx === 0 ? step.vol : step.vol * 0.72;
                    mainGain.gain.setValueAtTime(0.001, startTime); mainGain.gain.linearRampToValueAtTime(noteVol, startTime + 0.014); mainGain.gain.exponentialRampToValueAtTime(0.001, startTime + step.dur);
                    mainOsc.connect(mainGain); mainGain.connect(masterFilter); mainOsc.start(startTime); mainOsc.stop(startTime + step.dur + 0.02);
                    if (fIdx === 0) {
                        const subOsc = audioCtx.createOscillator(), subGain = audioCtx.createGain();
                        subOsc.type = 'sine'; subOsc.frequency.setValueAtTime(freq * 0.5, startTime);
                        subGain.gain.setValueAtTime(0.001, startTime); subGain.gain.linearRampToValueAtTime(noteVol * 0.45, startTime + 0.018); subGain.gain.exponentialRampToValueAtTime(0.001, startTime + step.dur * 0.9);
                        subOsc.connect(subGain); subGain.connect(masterFilter); subOsc.start(startTime); subOsc.stop(startTime + step.dur + 0.02);
                    }
                });
            });
        }
    } catch {}
}

// --- 狀態持久化（YT API Key 僅存 sessionStorage，不留存於 localStorage） ---
function loadSavedState() {
    try {
        const saved = localStorage.getItem('gacha_lucky_tool_v4');
        if (saved) {
            const parsed = JSON.parse(saved);
            if (parsed.appMode === 'normal' || parsed.appMode === 'ytSuperChat') state.appMode = parsed.appMode;
            if (Array.isArray(parsed.allItems)) state.allItems = parsed.allItems;
            if (Array.isArray(parsed.availablePool)) state.availablePool = parsed.availablePool;
            if (parsed.itemColors && typeof parsed.itemColors === 'object') state.itemColors = parsed.itemColors;
            if (Array.isArray(parsed.history)) state.history = parsed.history;
            if (Array.isArray(parsed.ytPool)) state.ytPool = parsed.ytPool;
            if (Array.isArray(parsed.ytHistory)) state.ytHistory = parsed.ytHistory;
            if (!isObsView && parsed.ytConfig && typeof parsed.ytConfig === 'object') {
                const isLegacyYtConfig = !parsed.ytConfig.currency;
                const { apiKey: _ignoreStoredKey, ...safeYtConfig } = parsed.ytConfig;
                state.ytConfig = { ...state.ytConfig, ...safeYtConfig };
                if (isLegacyYtConfig) state.ytConfig.allowDuplicateUser = true;
            }
            if (typeof parsed.removeAfterDraw === 'boolean') state.removeAfterDraw = parsed.removeAfterDraw;
            if (typeof parsed.soundEnabled === 'boolean') state.soundEnabled = parsed.soundEnabled;
            if (parsed.machineStyle === 'classic' || parsed.machineStyle === 'retro') state.machineStyle = parsed.machineStyle;
            if (parsed.theme) state.theme = parsed.theme;
            if (parsed.marquee) state.marquee = { ...state.marquee, ...parsed.marquee };
        }
        if (!isObsView) {
            const sessionKey = sessionStorage.getItem('gacha_yt_api_key_session');
            if (sessionKey) state.ytConfig.apiKey = sessionKey;
            const sessionEcpay = sessionStorage.getItem('gacha_ecpay_url_session');
            if (sessionEcpay) state.ytConfig.ecpayUrl = sessionEcpay;
        }
    } catch {}
    pruneItemColors();
    syncItemColors();
}

let _saveTimer = null;
let _saveIdleId = null;
let _saveDirty = false;

function flushStateToStorageNow() {
    if (_saveTimer) { clearTimeout(_saveTimer); _saveTimer = null; }
    if (_saveIdleId && typeof cancelIdleCallback === 'function') { cancelIdleCallback(_saveIdleId); _saveIdleId = null; }
    _saveDirty = false;
    try {
        const { apiKey, ecpayUrl, ...safeYtConfig } = state.ytConfig;
        localStorage.setItem('gacha_lucky_tool_v4', JSON.stringify({
            appMode: state.appMode,
            allItems: state.allItems,
            availablePool: state.availablePool,
            itemColors: state.itemColors,
            history: state.history,
            ytPool: state.ytPool,
            ytHistory: state.ytHistory,
            ytConfig: safeYtConfig,
            removeAfterDraw: state.removeAfterDraw,
            soundEnabled: state.soundEnabled,
            machineStyle: state.machineStyle,
            theme: state.theme,
            marquee: state.marquee
        }));
        if (apiKey) sessionStorage.setItem('gacha_yt_api_key_session', apiKey);
        else sessionStorage.removeItem('gacha_yt_api_key_session');
        if (ecpayUrl) sessionStorage.setItem('gacha_ecpay_url_session', ecpayUrl);
        else sessionStorage.removeItem('gacha_ecpay_url_session');
    } catch {}
}

function saveStateToStorage(immediate = false) {
    if (isObsView) return;
    if (immediate) {
        flushStateToStorageNow();
        return;
    }
    _saveDirty = true;
    if (_saveTimer) clearTimeout(_saveTimer);
    _saveTimer = setTimeout(() => {
        _saveTimer = null;
        if (typeof requestIdleCallback === 'function') {
            _saveIdleId = requestIdleCallback(() => {
                _saveIdleId = null;
                if (_saveDirty) flushStateToStorageNow();
            }, { timeout: 600 });
        } else {
            flushStateToStorageNow();
        }
    }, 250);
}

if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => { if (_saveDirty) flushStateToStorageNow(); });
    window.addEventListener('beforeunload', () => { if (_saveDirty) flushStateToStorageNow(); });
}

// Pre-allocated persistent DOM Object Pool for chamber capsules (zero innerHTML teardown/recreation!)
let _capsuleChamberEl = null;
let _capsuleBallPool = [];
let _lastPoolTagSignature = '';

function ensureCapsuleBallPool(chamber) {
    if (_capsuleChamberEl === chamber && _capsuleBallPool.length === CHAMBER_POSITIONS.length) {
        return _capsuleBallPool;
    }
    chamber.innerHTML = '';
    _capsuleChamberEl = chamber;
    _capsuleBallPool = [];
    const frag = document.createDocumentFragment();
    for (let i = 0; i < CHAMBER_POSITIONS.length; i++) {
        const pos = CHAMBER_POSITIONS[i];
        const ball = document.createElement('div');
        ball.className = 'gacha-ball-3d absolute w-[58px] h-[58px]';
        ball.style.left = `${pos.left}px`;
        ball.style.bottom = `${pos.bottom}px`;
        ball.style.setProperty('--rot', `${pos.rot}deg`);
        ball.style.setProperty('--dx', `${(i % 2 === 0 ? 1 : -1) * 14}px`);
        ball.style.transform = `rotate(${pos.rot}deg)`;
        ball.style.display = 'none';
        frag.appendChild(ball);
        _capsuleBallPool.push(ball);
    }
    chamber.appendChild(frag);
    return _capsuleBallPool;
}

function renderChamberCapsules(animateMix = false) {
    const chamber = document.getElementById('capsuleChamber');
    if (!chamber) return;
    const poolNodes = ensureCapsuleBallPool(chamber);

    syncItemColors();
    let activePool = getActivePool();

    if (state.hasDroppedCapsule && !state.isCapsuleOpened) {
        const isYt = state.appMode === 'ytSuperChat';
        if (isYt || state.removeAfterDraw) {
            const drawnKey = isYt ? state.currentDrawnSuperChat?.id : state.currentDrawnItem;
            if (drawnKey) {
                const copyPool = [...activePool];
                const removeIdx = isYt
                    ? copyPool.findIndex((item) => item.id === drawnKey)
                    : copyPool.indexOf(drawnKey);
                if (removeIdx !== -1) {
                    copyPool.splice(removeIdx, 1);
                    activePool = copyPool;
                }
            }
        }
    }

    const displayCount = Math.min(activePool.length, poolNodes.length);
    for (let i = 0; i < poolNodes.length; i++) {
        const ball = poolNodes[i];
        if (i < displayCount) {
            const entry = activePool[i];
            const colorKey = typeof entry === 'object' ? entry.id : entry;
            const color = getCapsuleColorForItem(colorKey, i);
            if (ball.style.display !== '') ball.style.display = '';
            if (ball.dataset.bg !== color.gradient) {
                ball.dataset.bg = color.gradient;
                ball.style.background = color.gradient;
            }
            if (animateMix) {
                ball.classList.remove('animate-capsule-mix');
                ball.dataset.mix = '1';
            } else if (ball.classList.contains('animate-capsule-mix')) {
                ball.classList.remove('animate-capsule-mix');
            }
        } else if (ball.style.display !== 'none') {
            ball.style.display = 'none';
            ball.classList.remove('animate-capsule-mix');
        }
    }
    if (animateMix && displayCount > 0) {
        // Trigger a single batched style flush via rAF instead of N synchronous reflows
        requestAnimationFrame(() => {
            for (let i = 0; i < displayCount; i++) {
                if (poolNodes[i].style.display !== 'none') {
                    poolNodes[i].classList.add('animate-capsule-mix');
                }
            }
        });
    }
    syncObs(animateMix ? 'mix' : undefined);
}

function renderMarqueeBoard() {
    const subText = state.marquee.subTitle || 'LUCKY GACHA';
    const mainText = state.marquee.mainTitle || '今日幸運扭蛋';
    ['marqueeSubTitle', 'modalMarqueeSubPreview'].forEach((id) => { const el = document.getElementById(id); if (el) el.textContent = subText; });
    ['marqueeMainTitle', 'modalMarqueeMainPreview'].forEach((id) => { const el = document.getElementById(id); if (el) el.textContent = mainText; });
    syncObs();
}

function renderDesktopPoolTags() {
    const container = document.getElementById('desktopPreviewTags');
    if (!container) return;
    const isYt = state.appMode === 'ytSuperChat';
    const list = isYt ? state.ytPool : state.availablePool;
    const MAX_VISIBLE_TAGS = 60;
    const visibleKeys = list.slice(0, MAX_VISIBLE_TAGS).map((entry) => (isYt ? entry.id : entry));
    const sig = JSON.stringify([state.appMode, list.length, visibleKeys]);
    if (sig === _lastPoolTagSignature) return;
    _lastPoolTagSignature = sig;

    if (isYt) {
        if (state.ytPool.length === 0) {
            container.innerHTML = `<span class="text-xs font-bold text-slate-400">還沒有贊助名單，點「串接設定」連線，或按「管理」手動加上去</span>`;
            return;
        }
        const visible = state.ytPool.slice(0, MAX_VISIBLE_TAGS);
        const overflow = state.ytPool.length - visible.length;
        container.innerHTML = visible.map((sc) => `
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF4EA] border border-[#132A46] text-xs font-black text-[#132A46]">
                <span class="truncate max-w-[115px]">${escapeHtml(sc.author)}</span>
                <span class="px-1.5 py-0.5 rounded bg-[#FDE68A] border border-[#132A46]/40 text-[10px] font-black text-[#132A46]">${escapeHtml(sc.amount)}</span>
            </span>
        `).join('') + (overflow > 0 ? `<span class="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#132A46] text-xs font-black text-[#FDE68A]">+${overflow} 筆</span>` : '');
        return;
    }
    if (state.availablePool.length === 0) {
        container.innerHTML = `<span class="text-xs font-bold text-slate-400">蛋艙已空，請點擊右上角編輯或補滿</span>`;
        return;
    }
    syncItemColors();
    const visible = state.availablePool.slice(0, MAX_VISIBLE_TAGS);
    const overflow = state.availablePool.length - visible.length;
    container.innerHTML = visible.map((item) => `
        <span class="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#FAF4EA] border border-[#132A46] text-xs font-bold text-[#132A46]">
            <span class="truncate max-w-[160px]">${escapeHtml(item)}</span>
        </span>
    `).join('') + (overflow > 0 ? `<span class="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#132A46] text-xs font-black text-[#FDE68A]">+${overflow} 項</span>` : '');
}

function returnedTag(entry) {
    return entry.returned ? '<span class="shrink-0 px-1.5 py-0.5 rounded bg-white border border-[#132A46]/40 text-[10px] font-black text-slate-500">已放回</span>' : '';
}

function renderRecentHistory() {
    const listEl = document.getElementById('recentHistoryList');
    const labelEl = document.getElementById('recentCountLabel');
    if (!listEl || !labelEl) return;
    const activeHistory = getActiveHistory();
    if (activeHistory.length === 0) {
        labelEl.textContent = '尚無紀錄';
        listEl.innerHTML = `<span class="text-xs font-bold text-slate-400">轉出扭蛋後會顯示在這裡</span>`;
        return;
    }
    labelEl.textContent = `共 ${activeHistory.length} 顆`;
    if (state.appMode === 'ytSuperChat') {
        listEl.innerHTML = activeHistory.slice(0, 6).map((h, i) => `
            <span class="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg ${i === 0 ? 'bg-[#FDE68A] border-[#132A46]' : 'bg-[#F8FAFC] border-slate-300'} border text-xs font-black text-[#132A46]">
                <span class="text-[10px] text-slate-500">${escapeHtml(h.time)}</span>
                <span class="truncate max-w-[100px]">${escapeHtml(h.author)}</span>
                <span class="text-[10px] text-[#0284C7]">${escapeHtml(h.amount)}</span>
                ${returnedTag(h)}
            </span>
        `).join('');
    } else {
        listEl.innerHTML = activeHistory.slice(0, 6).map((h, i) => `
            <span class="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg ${i === 0 ? 'bg-[#FDE68A] border-[#132A46]' : 'bg-[#F8FAFC] border-slate-300'} border text-xs font-black text-[#132A46]">
                <span class="text-[10px] text-slate-500">${escapeHtml(h.time)}</span>
                <span class="truncate max-w-[120px]">${escapeHtml(h.text)}</span>
                ${returnedTag(h)}
            </span>
        `).join('');
    }
}

function setTheme(themeKey, notify = false) {
    state.theme = themeKey;
    applyMachineAppearance();
    saveStateToStorage();
    if (notify) {
        const names = { red: '經典朱紅', limeGreen: '抹茶灰綠', yellowBlue: '芥末黃藍' };
        showToast(`已切換為「${names[themeKey] || themeKey}」配色`);
    }
}

function setMachineStyle(styleKey) {
    state.machineStyle = styleKey === 'retro' ? 'retro' : 'classic';
    applyMachineAppearance();
    saveStateToStorage();
    showToast(state.machineStyle === 'retro' ? '已切換為「復古」機型' : '已切換為「經典」機型');
}

function applyMachineAppearance() {
    const isRetro = state.machineStyle === 'retro';
    const theme = state.theme || 'red';
    const classicBtn = document.getElementById('style-classic-btn');
    const retroBtn = document.getElementById('style-retro-btn');
    if (classicBtn && retroBtn) {
        classicBtn.className = !isRetro ? 'px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-black transition-all bg-[#FDE68A] text-[#132A46] shadow-xs whitespace-nowrap cursor-pointer' : 'px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-black transition-all text-white/80 hover:text-white whitespace-nowrap cursor-pointer';
        retroBtn.className = isRetro ? 'px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-black transition-all bg-[#FDE68A] text-[#132A46] shadow-xs whitespace-nowrap cursor-pointer' : 'px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-black transition-all text-white/80 hover:text-white whitespace-nowrap cursor-pointer';
    }
    document.querySelectorAll('.theme-btn').forEach((btn) => { btn.classList.remove('ring-2', 'ring-white', 'opacity-100'); btn.classList.add('opacity-75'); });
    const activeThemeBtn = document.getElementById(`theme-${theme}`);
    if (activeThemeBtn) { activeThemeBtn.classList.add('ring-2', 'ring-white', 'opacity-100'); activeThemeBtn.classList.remove('opacity-75'); }

    const topCap = document.getElementById('machineTopCap');
    const bottomBase = document.getElementById('machineBottomBase');
    const upperShell = document.getElementById('machineUpperShell');
    const lowerBody = document.getElementById('machineLowerBody');
    const waistBand = document.getElementById('machineWaistBand');
    const dialRing = document.querySelector('.dial-ring');

    const palettes = {
        red: { cap: 'linear-gradient(180deg, #FF5E5E 0%, #EF4444 55%, #DC2626 100%)', base: 'linear-gradient(180deg, #EF4444 0%, #B91C1C 100%)', body: 'linear-gradient(180deg, #EF4444 0%, #DC2626 65%, #B91C1C 100%)', dial: 'conic-gradient(from 20deg, #0284C7 0deg 40deg, #0EA5E9 40deg 230deg, #38BDF8 230deg 310deg, #0284C7 310deg 360deg)' },
        limeGreen: { cap: 'linear-gradient(180deg, #E2E8F0 0%, #CBD5E1 60%, #94A3B8 100%)', base: 'linear-gradient(180deg, #CBD5E1 0%, #94A3B8 100%)', body: 'linear-gradient(180deg, #A3D66C 0%, #78AD42 65%, #669934 100%)', dial: 'conic-gradient(from 20deg, #1D4ED8 0deg 40deg, #2563EB 40deg 230deg, #60A5FA 230deg 310deg, #1D4ED8 310deg 360deg)' },
        yellowBlue: { cap: 'linear-gradient(180deg, #4DC8E8 0%, #29B6D8 55%, #0E99BD 100%)', base: 'linear-gradient(180deg, #29B6D8 0%, #0E99BD 100%)', upper: 'linear-gradient(180deg, #F8DF83 0%, #F3CA52 65%, #E5B632 100%)', body: 'linear-gradient(180deg, #F8DF83 0%, #F3CA52 65%, #E5B632 100%)', dial: 'conic-gradient(from 20deg, #0E99BD 0deg 40deg, #29B6D8 40deg 230deg, #67D4EF 230deg 310deg, #0E99BD 310deg 360deg)' }
    };
    const p = palettes[theme] || palettes.red;
    if (topCap) topCap.style.background = p.cap;
    if (bottomBase) bottomBase.style.background = p.base;
    if (dialRing) dialRing.style.background = p.dial;

    const toggleEl = (id, show) => { const el = document.getElementById(id); if (el) el.classList.toggle('hidden', !show); };
    toggleEl('classicCapHighlight', !isRetro); toggleEl('retroTopLock', isRetro);
    toggleEl('classicScrewL', !isRetro); toggleEl('classicScrewR', !isRetro);
    toggleEl('retroPillarL', isRetro); toggleEl('retroPillarR', isRetro);
    toggleEl('retroCenterRod', isRetro); toggleEl('retroBodyPillarL', isRetro); toggleEl('retroBodyPillarR', isRetro);
    toggleEl('classicChuteFlap', !isRetro); toggleEl('retroChuteFlap', isRetro);

    const classicFlap = document.getElementById('classicChuteFlap');
    if (classicFlap) {
        classicFlap.style.transform = state.hasDroppedCapsule ? 'perspective(220px) rotateX(68deg) scaleY(0.42)' : 'perspective(220px) rotateX(0deg) scaleY(1)';
        classicFlap.style.opacity = state.hasDroppedCapsule ? '0.32' : '1';
    }
    const retroFlap = document.getElementById('retroChuteFlap');
    if (retroFlap) {
        retroFlap.style.transform = state.hasDroppedCapsule ? 'scaleY(0.18)' : 'scaleY(1)';
        retroFlap.style.opacity = state.hasDroppedCapsule ? '0.2' : '1';
    }

    if (isRetro) {
        if (topCap) topCap.className = 'toy-3d-cap h-7 mx-1.5 rounded-t-2xl shadow-[inset_0_3px_4px_rgba(255,255,255,0.55),0_4px_8px_rgba(0,0,0,0.08)] relative flex items-center justify-center';
        if (upperShell) { upperShell.className = 'toy-3d-shell mx-2.5 p-3 border-b border-slate-300/80 relative transition-all'; upperShell.style.background = theme === 'yellowBlue' ? p.upper : ''; }
        if (waistBand) { waistBand.className = 'h-3 mx-2.5 shadow-inner flex items-center justify-between px-4 transition-all'; waistBand.style.background = p.cap; }
        if (lowerBody) { lowerBody.className = 'toy-3d-body mx-2.5 p-4 relative transition-all'; lowerBody.style.background = p.body; }
        if (bottomBase) bottomBase.className = 'toy-3d-cap h-4 mx-1.5 rounded-b-2xl shadow-[0_18px_32px_-4px_rgba(15,23,42,0.34),inset_0_1px_1px_rgba(255,255,255,0.35)]';
    } else {
        if (topCap) topCap.className = 'toy-3d-cap h-7 mx-3 rounded-t-3xl shadow-[inset_0_3px_4px_rgba(255,255,255,0.55),0_4px_8px_rgba(0,0,0,0.08)] relative flex items-center justify-center';
        if (upperShell) { upperShell.className = 'toy-3d-shell bg-white p-3 rounded-t-2xl border-b border-slate-200/80 relative transition-all'; upperShell.style.background = theme === 'yellowBlue' ? p.upper : ''; }
        if (waistBand) { waistBand.className = 'h-2 mx-3.5 bg-gradient-to-b from-slate-300/90 via-slate-200/80 to-slate-100 shadow-inner flex items-center justify-between px-4 transition-all'; waistBand.style.background = ''; }
        if (lowerBody) { lowerBody.className = 'toy-3d-body p-4 rounded-b-3xl relative transition-all'; lowerBody.style.background = (theme === 'limeGreen' || theme === 'yellowBlue') ? p.body : ''; }
        if (bottomBase) bottomBase.className = 'toy-3d-cap h-4 mx-3 rounded-b-2xl shadow-[0_18px_32px_-4px_rgba(15,23,42,0.34),inset_0_1px_1px_rgba(255,255,255,0.35)]';
    }
    syncObs();
}

function updateUIControls() {
    const isYt = state.appMode === 'ytSuperChat';
    const activePool = getActivePool();
    const plateDot = document.getElementById('machineModePlateDot');
    const plateText = document.getElementById('machineModePlateText');
    const plateBtn = document.getElementById('machineModePlateBtn');
    if (plateDot && plateText) {
        if (isYt) {
            plateDot.className = `w-1.5 h-1.5 rounded-full bg-[#F43F5E] transition-colors ${state.ytLive.isConnected ? 'animate-pulse' : ''}`;
            plateText.textContent = '直播贊助';
            plateText.className = 'text-xs font-black tracking-wider text-[#DC2626]';
            if (plateBtn) plateBtn.title = '目前：直播與贊助留言模式（點擊切回自訂模式）';
        } else {
            plateDot.className = 'w-1.5 h-1.5 rounded-full bg-[#E2B87E] transition-colors';
            plateText.textContent = '自訂模式';
            plateText.className = 'text-xs font-black tracking-wider text-[#132A46]';
            if (plateBtn) plateBtn.title = '目前：自訂模式（點擊切換為直播與贊助留言）';
        }
    }

    const normalRow = document.getElementById('normalModeControlRow');
    const ytRow = document.getElementById('ytModeControlRow');
    if (normalRow) normalRow.classList.toggle('hidden', isYt);
    if (ytRow) ytRow.classList.toggle('hidden', !isYt);

    const poolHeaderTitle = document.getElementById('poolHeaderTitle');
    const poolEditBtn = document.getElementById('poolEditBtn');
    const machineFillBtn = document.getElementById('machineFillBtn');
    if (poolHeaderTitle) poolHeaderTitle.textContent = isYt ? '贊助留言待抽名單' : '蛋艙內容';
    if (poolEditBtn) { poolEditBtn.textContent = isYt ? '管理' : '編輯'; poolEditBtn.onclick = isYt ? openYtPoolModal : openSettingsModal; }
    if (machineFillBtn) {
        machineFillBtn.title = isYt ? '管理贊助留言待抽名單' : '填裝自訂蛋艙內容';
        machineFillBtn.setAttribute('aria-label', isYt ? '填裝（管理贊助留言待抽名單）' : '填裝自訂蛋艙內容');
    }

    document.querySelectorAll('.pool-count-badge').forEach((el) => {
        el.textContent = isYt ? `${activePool.length} 筆` : `${state.availablePool.length} / ${state.allItems.length} 顆`;
    });

    const ytDot = document.getElementById('ytLiveStatusDot');
    const ytText = document.getElementById('ytLiveStatusText');
    if (ytDot && ytText) {
        const activeLabel = state.ytLive.activePlatform === 'twitch'
            ? 'Twitch 直播'
            : (state.ytLive.activePlatform === 'ecpay' ? '綠界贊助' : 'YT 直播');
        if (state.ytLive.isExpired) {
            ytDot.className = 'w-2 h-2 rounded-full bg-[#F59E0B]';
            ytText.textContent = `限時已截止・剩餘 ${state.ytPool.length} 筆可抽`;
        } else if (state.ytLive.activePlatform === 'ecpay' && !state.ytLive.ecpayOnline) {
            ytDot.className = 'w-2 h-2 rounded-full bg-[#F59E0B] animate-pulse';
            ytText.textContent = `綠界重新連線中…・目前 ${state.ytPool.length} 筆`;
        } else if (state.ytLive.isConnected) {
            ytDot.className = 'w-2 h-2 rounded-full bg-[#10B981] animate-pulse';
            ytText.textContent = `${activeLabel}連線中・已累積 ${state.ytPool.length} 筆贊助`;
        } else {
            ytDot.className = 'w-2 h-2 rounded-full bg-slate-400';
            ytText.textContent = `直播贊助待機中・目前 ${state.ytPool.length} 筆`;
        }
    }
    updateYtCountdownDisplay();

    const modeText = document.getElementById('modeBadgeText');
    const refillBtn = document.getElementById('quickAutoRefillBtn');
    const refillPill = document.getElementById('quickRefillPill');
    const refillDot = document.getElementById('quickRefillDot');
    const refillIcon = document.getElementById('quickRefillInfinityIcon');
    const isUnlimited = !state.removeAfterDraw;
    if (modeText) modeText.textContent = isUnlimited ? '無限填裝・轉出自動放回' : '一般模式・轉出不放回';
    if (refillBtn) refillBtn.setAttribute('aria-pressed', String(isUnlimited));
    if (refillPill) refillPill.className = `w-7 h-4 rounded-full p-0.5 flex items-center transition-colors ${isUnlimited ? 'bg-[#0284C7]' : 'bg-slate-300'}`;
    if (refillDot) refillDot.className = `w-3 h-3 rounded-full bg-white shadow-xs transition-transform ${isUnlimited ? 'translate-x-3' : 'translate-x-0'}`;
    if (refillIcon) refillIcon.setAttribute('class', `w-3.5 h-3.5 transition-colors ${isUnlimited ? 'text-[#0284C7]' : 'text-slate-400'}`);

    const crankLabel = document.getElementById('crankLabelTag');
    if (crankLabel) crankLabel.textContent = state.hasDroppedCapsule ? '請先取蛋' : '轉動把手';

    if (!isObsView) {
        renderDesktopPoolTags();
        renderRecentHistory();
        updatePutBackButton();
    }
    syncObs();
}

function resetYtModeData() {
    if (state.ytLive.isConnected || state.ytLive.countdownTimer) stopYtLivePolling();
    setNotice('live', false); setNotice('currency', false); rememberLive(null);
    state.ytPool = []; state.ytHistory = []; state.currentDrawnSuperChat = null;
    forgetSponsorVoteKey();
    state.ytLive.isExpired = false; state.ytLive.endTime = null;
    state.ytConfig = {
        videoUrlOrId: '', apiKey: '', currency: 'TWD', minAmount: 0,
        amountMode: 'flat', maxBallsPerSc: 10, foreignCurrencyMode: 'convert',
        durationMinutes: 0, allowDuplicateUser: true
    };
}

function toggleAppMode() { setAppMode(state.appMode === 'ytSuperChat' ? 'normal' : 'ytSuperChat'); }

function handleMachineFillClick() {
    if (state.appMode === 'ytSuperChat') {
        openYtPoolModal();
    } else {
        openSettingsModal();
    }
}

function setAppMode(mode) {
    if (state.isSpinning) return;
    if (state.hasDroppedCapsule) { showToast('請先開啟取物口中的扭蛋再切換模式'); return; }
    const nextMode = mode === 'ytSuperChat' ? 'ytSuperChat' : 'normal';
    if (nextMode === state.appMode) return;
    if (nextMode === 'ytSuperChat') {
        state.appMode = nextMode;
        saveStateToStorage(); renderChamberCapsules(false); updateUIControls();
        showToast('已切換為「直播贊助」模式（已保留自訂資料）');
        setTimeout(() => openYtConfigModal(), 160);
        return;
    }
    openConfirmModal({
        title: '切換至自訂模式',
        message: '切換後將中斷目前的直播／贊助連線，並清空待抽贊助名單與設定，確定要切換嗎？',
        confirmText: '確定切換',
        onConfirm: () => {
            resetYtModeData();
            state.appMode = nextMode;
            saveStateToStorage(); renderChamberCapsules(false); updateUIControls();
            showToast('已切換為「自訂模式」');
        }
    });
}

function toggleSound() {
    state.soundEnabled = !state.soundEnabled;
    if (state.soundEnabled) unlockWebAudio();
    document.querySelectorAll('.sound-toggle-btn').forEach((btn) => {
        btn.querySelector('.sound-on-icon').classList.toggle('hidden', !state.soundEnabled);
        btn.querySelector('.sound-off-icon').classList.toggle('hidden', state.soundEnabled);
    });
    showToast(state.soundEnabled ? '音效已開啟' : '已靜音');
    saveStateToStorage();
}

function handleMainAction() { if (state.hasDroppedCapsule) openDroppedCapsule(); else spinGachapon(); }

function animateMachineSpin() {
    const crankLabel = document.getElementById('crankLabelTag');
    if (crankLabel) crankLabel.textContent = '轉動中…';

    const crankHandle = document.getElementById('crankHandle');
    if (crankHandle) { crankHandle.classList.remove('animate-crank-spin'); void crankHandle.offsetWidth; crankHandle.classList.add('animate-crank-spin'); }

    const machine = document.getElementById('gachaMachine');
    machine.classList.remove('animate-machine-shake'); void machine.offsetWidth; machine.classList.add('animate-machine-shake');
}

function renderChuteCapsule() {
    const droppedEl = document.getElementById('droppedCapsule');
    document.getElementById('chuteEmptyHint').classList.toggle('hidden', state.hasDroppedCapsule);
    if (state.hasDroppedCapsule) droppedEl.style.background = state.currentCapsuleColor.gradient;
    droppedEl.classList.toggle('hidden', !state.hasDroppedCapsule);
}

function animateCapsuleDrop() {
    const randomEndRot = Math.round((Math.random() - 0.5) * 96);
    const randomStartRot = randomEndRot + (Math.random() > 0.5 ? 75 : -75);
    const randomOffsetX = Math.round((Math.random() - 0.5) * 8);
    const droppedEl = document.getElementById('droppedCapsule');
    renderChuteCapsule();
    droppedEl.style.setProperty('--drop-end-rot', `${randomEndRot}deg`);
    droppedEl.style.setProperty('--drop-start-rot', `${randomStartRot}deg`);
    droppedEl.style.setProperty('--drop-x', `${randomOffsetX}px`);
    droppedEl.classList.remove('animate-drop-chute'); void droppedEl.offsetWidth; droppedEl.classList.add('animate-drop-chute');

    const chuteSlot = document.getElementById('chuteSlot');
    if (chuteSlot) { chuteSlot.classList.remove('animate-chute-impact'); void chuteSlot.offsetWidth; setTimeout(() => chuteSlot.classList.add('animate-chute-impact'), 310); }
}

function spinGachapon() {
    if (state.isSpinning) return;
    if (state.hasDroppedCapsule) { openDroppedCapsule(); return; }
    const activePool = getActivePool();
    if (activePool.length === 0) {
        if (state.appMode === 'ytSuperChat') { showToast('蛋艙裡還沒有贊助名單，先去連直播或手動加一筆吧'); openYtConfigModal(); }
        else { showToast('蛋艙已空，請先填裝扭蛋'); openSettingsModal(); }
        return;
    }

    state.isSpinning = true;
    updateUIControls();
    playTone('crank');

    animateMachineSpin();
    renderChamberCapsules(true);
    syncObs('spin');

    setTimeout(() => {
        syncItemColors();
        // 轉動期間名單可能被清空或替換，要用當下的名單
        const poolNow = getActivePool();
        if (poolNow.length === 0) {
            state.isSpinning = false;
            renderChamberCapsules(false);
            updateUIControls();
            return;
        }
        const randomIndex = Math.floor(Math.random() * poolNow.length);
        if (state.appMode === 'ytSuperChat') {
            const selectedSc = state.ytPool[randomIndex];
            state.currentDrawnSuperChat = selectedSc;
            state.currentDrawnItem = selectedSc.author;
            state.currentDrawnIndex = randomIndex;
            state.currentCapsuleColor = getCapsuleColorForItem(selectedSc.id, randomIndex);
        } else {
            const selectedItem = state.availablePool[randomIndex];
            state.currentDrawnSuperChat = null;
            state.currentDrawnItem = selectedItem;
            state.currentDrawnIndex = randomIndex;
            state.currentCapsuleColor = getCapsuleColorForItem(selectedItem, randomIndex);
        }

        state.isSpinning = false;
        state.hasDroppedCapsule = true;
        state.isCapsuleOpened = false;
        state.drawnAt = Date.now();

        saveStateToStorage();
        renderChamberCapsules(false);

        animateCapsuleDrop();
        playTone('drop');
        applyMachineAppearance();
        updateUIControls();
        syncObs('drop');
        showToast('扭蛋已掉入取物口');
    }, 680);
}

function openDroppedCapsule() {
    if (!state.hasDroppedCapsule || !state.currentDrawnItem) { showToast('請先轉動把手轉出扭蛋'); return; }
    state.isCapsuleOpened = false;
    state.isRevealOpen = true;
    state.extendedIdeas = [];
    renderClosedCapsule();
    syncObs();
}

let revealPaperTimer;

function renderClosedCapsule() {
    clearTimeout(revealPaperTimer);
    revealPaperTimer = undefined;
    const modal = document.getElementById('revealModal');
    const stage = document.getElementById('capsuleStage');
    const capsuleObj = document.getElementById('interactiveCapsule');
    const topHalf = document.getElementById('capsuleTopHalf');
    const bottomHalf = document.getElementById('capsuleBottomHalf');
    const tapHint = document.getElementById('tapToOpenHint');
    const paperCard = document.getElementById('fortunePaperCard');
    const actionsBox = document.getElementById('revealActions');

    bottomHalf.style.background = state.currentCapsuleColor.gradient;
    topHalf.style.transform = 'translateY(0) translateX(0) rotate(0deg)'; topHalf.style.opacity = '1';
    bottomHalf.style.transform = 'translateY(0) translateX(0) rotate(0deg)'; bottomHalf.style.opacity = '1';
    if (stage) stage.classList.add('cursor-pointer');
    capsuleObj.classList.remove('pointer-events-none'); capsuleObj.classList.add('animate-float-capsule');
    tapHint.classList.remove('hidden');
    paperCard.classList.remove('scale-100', 'opacity-100'); paperCard.classList.add('scale-50', 'opacity-0', 'pointer-events-none');
    const secondaryBox = document.getElementById('revealSecondaryActions');
    [actionsBox, secondaryBox].forEach((el) => { el.classList.add('hidden'); el.classList.remove('flex'); });
    document.getElementById('putBackHint').classList.add('hidden');
    document.getElementById('revealStatusBadge').textContent = '獲得一顆扭蛋';

    const isYtSc = Boolean(state.currentDrawnSuperChat);
    document.getElementById('extendedContentPanel').classList.add('hidden');
    document.getElementById('extendedContentList').innerHTML = '';
    const keyBox = document.getElementById('geminiKeySetupBox');
    if (keyBox) keyBox.classList.add('hidden');
    const changeKeyBtn = document.getElementById('changeGeminiKeyBtn');
    if (changeKeyBtn) changeKeyBtn.classList.add('hidden');
    const hintEl = document.getElementById('extendedPanelHint');
    if (hintEl) hintEl.textContent = '';
    document.getElementById('extendContentBtn').disabled = false;
    document.getElementById('extendBtnText').textContent = isYtSc ? '截圖留存' : '延伸內容';
    document.getElementById('extendBtnIcon').innerHTML = isYtSc
        ? '<path d="M9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.65 0-3 1.35-3 3s1.35 3 3 3 3-1.35 3-3-1.35-3-3-3z"/>'
        : '<path d="M12 1L14.8 9.2L23 12L14.8 14.8L12 23L9.2 14.8L1 12L9.2 9.2L12 1Z"/>';

    modal.classList.remove('hidden'); modal.classList.add('flex');
}

function spawnConfettiBurst() {
    const stage = document.getElementById('capsuleStage');
    if (!stage) return;
    stage.querySelectorAll('.confetti-piece').forEach((el) => el.remove());
    const colors = ['#0EA5E9', '#F59E0B', '#F43F5E', '#10B981', '#8B5CF6', '#38BDF8', '#FBBF24'];
    for (let i = 0; i < 28; i++) {
        const piece = document.createElement('div');
        piece.className = 'confetti-piece';
        const angle = (Math.PI * 2 * i) / 28 + (Math.random() - 0.5) * 0.35;
        const dist = 65 + Math.random() * 85;
        const color = colors[i % colors.length];
        piece.style.setProperty('--tx', `${Math.cos(angle) * dist}px`);
        piece.style.setProperty('--ty', `${Math.sin(angle) * dist - 12}px`);
        piece.style.setProperty('--rot', `${(Math.random() - 0.5) * 540}deg`);
        piece.style.animationDelay = `${Math.random() * 0.08}s`;
        if (i % 3 === 0) piece.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="${color}"><path d="M12 0L14.8 9.2L24 12L14.8 14.8L12 23L9.2 14.8L0 12L9.2 9.2L12 0Z"/></svg>`;
        else if (i % 3 === 1) { piece.style.width = '9px'; piece.style.height = '5px'; piece.style.borderRadius = '2px'; piece.style.backgroundColor = color; }
        else { piece.style.width = '7px'; piece.style.height = '7px'; piece.style.borderRadius = '9999px'; piece.style.backgroundColor = color; }
        stage.appendChild(piece);
    }
}

const MAX_HISTORY = 1000;
let currentHistoryEntry = null;

function crackOpenCapsule() {
    if (state.isCapsuleOpened) return;
    state.isCapsuleOpened = true;
    state.drawnWasRemoved = true;
    if (state.currentDrawnItem) {
        const nowStr = new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' });
        if (state.currentDrawnSuperChat) {
            const scIdx = state.ytPool.findIndex((item) => item.id === state.currentDrawnSuperChat.id);
            if (scIdx !== -1) state.ytPool.splice(scIdx, 1);
            state.ytHistory.unshift({
                id: state.currentDrawnSuperChat.id,
                author: state.currentDrawnSuperChat.author,
                amount: state.currentDrawnSuperChat.amount,
                message: state.currentDrawnSuperChat.message,
                time: nowStr
            });
            if (state.ytHistory.length > MAX_HISTORY) state.ytHistory.pop();
        } else {
            if (state.removeAfterDraw) {
                let poolIdx = state.currentDrawnIndex;
                if (poolIdx < 0 || state.availablePool[poolIdx] !== state.currentDrawnItem) poolIdx = state.availablePool.indexOf(state.currentDrawnItem);
                if (poolIdx !== -1) state.availablePool.splice(poolIdx, 1);
            } else {
                state.drawnWasRemoved = !state.availablePool.includes(state.currentDrawnItem);
            }
            state.history.unshift({ text: state.currentDrawnItem, time: nowStr });
            if (state.history.length > MAX_HISTORY) state.history.pop();
        }
        currentHistoryEntry = getActiveHistory()[0];
        state.currentDrawnIndex = -1;
        pruneItemColors();
        saveStateToStorage();
        renderChamberCapsules(false);
        updateUIControls();
    }

    playTone('pop');
    renderCrackedCapsule();
    syncObs();
}

function renderCrackedCapsule() {
    const sc = state.currentDrawnSuperChat;
    const amountBadge = document.getElementById('drawnAmountSubBadge');
    const srcLabel = sc && (sc.sourceLabel || (sc.isSticker ? '超級貼圖' : 'Super Chat'));
    document.getElementById('paperCategoryBadge').textContent = sc ? `${srcLabel}得主` : '扭蛋內容';
    document.getElementById('drawnResultText').textContent = sc ? sc.author : state.currentDrawnItem;
    amountBadge.querySelector('span').textContent = sc ? `${sc.amount}・${srcLabel}` : '';
    amountBadge.classList.toggle('hidden', !sc);
    document.getElementById('drawnTimestamp').textContent = new Date(state.drawnAt).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    spawnConfettiBurst();
    const stage = document.getElementById('capsuleStage');
    const capsuleObj = document.getElementById('interactiveCapsule');
    const topHalf = document.getElementById('capsuleTopHalf');
    const bottomHalf = document.getElementById('capsuleBottomHalf');
    if (stage) stage.classList.remove('cursor-pointer');
    capsuleObj.classList.remove('animate-float-capsule'); capsuleObj.classList.add('pointer-events-none');
    document.getElementById('tapToOpenHint').classList.add('hidden');
    document.getElementById('revealStatusBadge').textContent = '已開啟扭蛋';
    topHalf.style.transform = 'translateY(-78px) translateX(-18px) rotate(-26deg)'; topHalf.style.opacity = '0';
    bottomHalf.style.transform = 'translateY(78px) translateX(18px) rotate(22deg)'; bottomHalf.style.opacity = '0';

    revealPaperTimer = setTimeout(() => {
        revealPaperTimer = undefined;
        const paperCard = document.getElementById('fortunePaperCard');
        const actionsBox = document.getElementById('revealActions');
        paperCard.classList.remove('scale-50', 'opacity-0', 'pointer-events-none'); paperCard.classList.add('scale-100', 'opacity-100');
        const secondaryBox = document.getElementById('revealSecondaryActions');
        [actionsBox, secondaryBox].forEach((el) => { el.classList.remove('hidden'); el.classList.add('flex'); });
        updatePutBackButton();
        if (state.currentDrawnSuperChat) toggleSuperChatMessagePanel();
        else if (isObsView && state.extendedIdeas.length) renderExtendedIdeas(state.extendedIdeas);
    }, 160);
}

function hideRevealModal() {
    clearTimeout(revealPaperTimer);
    revealPaperTimer = undefined;
    const modal = document.getElementById('revealModal');
    modal.classList.add('hidden'); modal.classList.remove('flex');
    const stage = document.getElementById('capsuleStage');
    if (stage) stage.querySelectorAll('.confetti-piece').forEach((el) => el.remove());
}

function closeRevealModal() {
    hideRevealModal();
    state.isRevealOpen = false;
    state.extendedIdeas = [];
    state.hasDroppedCapsule = false; state.currentDrawnItem = null; state.currentDrawnSuperChat = null;
    renderChuteCapsule();
    applyMachineAppearance(); updateUIControls();
}

// 蛋艙裡除了抽中的這顆，還有別顆才有重轉的意義
function hasOtherCapsules() {
    return getActivePool().length > (state.drawnWasRemoved ? 0 : 1);
}

function updatePutBackButton() {
    if (!state.isRevealOpen || !state.isCapsuleOpened) return;
    const canRespin = hasOtherCapsules();
    document.getElementById('putBackBtn').disabled = !canRespin;
    document.getElementById('putBackHint').classList.toggle('hidden', canRespin);
}

function putBackAndRespin() {
    if (!state.isRevealOpen || !state.isCapsuleOpened || !hasOtherCapsules()) return;
    if (state.drawnWasRemoved) {
        const sc = state.currentDrawnSuperChat;
        if (sc) {
            // 不允許重複入蛋時，這位觀眾若已有新的一顆，就維持一顆
            const isDuplicate = state.ytConfig.allowDuplicateUser !== true && state.ytPool.some((i) => i.author === sc.author);
            if (!isDuplicate) state.ytPool.push(sc);
        } else {
            state.availablePool.push(state.currentDrawnItem);
            if (!state.allItems.includes(state.currentDrawnItem)) state.allItems.push(state.currentDrawnItem);
        }
        state.drawnWasRemoved = false;
        syncItemColors();
    }
    if (currentHistoryEntry) currentHistoryEntry.returned = true;
    saveStateToStorage();
    closeRevealModal();
    spinGachapon();
}

const GEMINI_KEY_SESSION = 'gacha_gemini_api_key_session';

function getGeminiApiKey() {
    try { return (sessionStorage.getItem(GEMINI_KEY_SESSION) || '').trim(); } catch { return ''; }
}

function setGeminiApiKey(key) {
    try {
        const clean = (key || '').trim();
        if (clean) sessionStorage.setItem(GEMINI_KEY_SESSION, clean);
        else sessionStorage.removeItem(GEMINI_KEY_SESSION);
    } catch {}
}

function handleRevealSecondaryAction() {
    if (state.currentDrawnSuperChat) captureSuperChatScreenshot();
    else generateExtendedContent();
}

function toggleGeminiApiKeyVisibility() {
    const input = document.getElementById('geminiApiKeyInput');
    const showIcon = document.getElementById('geminiApiKeyEyeShow');
    const hideIcon = document.getElementById('geminiApiKeyEyeHide');
    if (!input) return;
    const isHidden = input.type === 'password';
    input.type = isHidden ? 'text' : 'password';
    if (showIcon) showIcon.classList.toggle('hidden', isHidden);
    if (hideIcon) hideIcon.classList.toggle('hidden', !isHidden);
}

function openGeminiKeySetup(noticeMsg = '') {
    const panel = document.getElementById('extendedContentPanel');
    const headerEl = document.getElementById('extendedPanelHeader');
    const titleEl = document.getElementById('extendedPanelTitle');
    const hintEl = document.getElementById('extendedPanelHint');
    const keyBox = document.getElementById('geminiKeySetupBox');
    const changeKeyBtn = document.getElementById('changeGeminiKeyBtn');
    const listEl = document.getElementById('extendedContentList');
    const input = document.getElementById('geminiApiKeyInput');

    if (headerEl) headerEl.classList.remove('hidden');
    if (titleEl) titleEl.innerHTML = `<span class="w-2 h-2 rounded-full bg-[#0284C7]"></span><span>AI 延伸靈感設定</span>`;
    if (hintEl) hintEl.textContent = '';
    if (changeKeyBtn) changeKeyBtn.classList.add('hidden');
    if (keyBox) keyBox.classList.remove('hidden');
    if (panel) panel.classList.remove('hidden');
    if (listEl) listEl.innerHTML = noticeMsg ? `<div class="py-1.5 px-2.5 rounded-lg bg-[#FEF3C7] border border-[#D97706] text-[11px] font-black text-[#92400E]">${escapeHtml(noticeMsg)}</div>` : '';
    if (input) {
        input.value = getGeminiApiKey();
        setTimeout(() => input.focus(), 60);
    }
}

function saveGeminiKeyAndExtend() {
    const input = document.getElementById('geminiApiKeyInput');
    const key = (input?.value || '').trim();
    if (!key) {
        showToast('請先貼上 Gemini API Key，或點下方改用 Google AI 模式');
        input?.focus();
        return;
    }
    setGeminiApiKey(key);
    generateExtendedContent();
}

async function callGeminiExtendApi(apiKey, payload, withSearch = true) {
    const body = withSearch ? payload : { ...payload, tools: undefined };

    // Prefer our Cloudflare Pages Function (/api/extend)
    try {
        const proxyRes = await fetch('/api/extend', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ apiKey, payload: body })
        });
        if (proxyRes.status !== 404 && proxyRes.status !== 405) {
            if (!proxyRes.ok) {
                const err = new Error(`HTTP ${proxyRes.status}`);
                err.status = proxyRes.status;
                throw err;
            }
            return await proxyRes.json();
        }
    } catch (proxyErr) {
        if (proxyErr?.status) throw proxyErr;
    }

    // Local dev fallback directly to Google AI Studio (supports both AQ. and AIzaSy... keys)
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    if (!response.ok) {
        const err = new Error(`HTTP ${response.status}`);
        // Google 對錯誤的金鑰回 400，不是 401
        err.status = (await response.text()).includes('API_KEY_INVALID') ? 401 : response.status;
        throw err;
    }
    return await response.json();
}

async function generateExtendedContent() {
    if (!state.currentDrawnItem) return;
    const drawnAt = state.drawnAt;
    const isCurrentReveal = () => state.isRevealOpen && state.isCapsuleOpened && state.drawnAt === drawnAt;
    const apiKey = getGeminiApiKey();
    if (!apiKey) {
        openGeminiKeySetup();
        return;
    }

    const btn = document.getElementById('extendContentBtn');
    const btnText = document.getElementById('extendBtnText');
    const panel = document.getElementById('extendedContentPanel');
    const headerEl = document.getElementById('extendedPanelHeader');
    const titleEl = document.getElementById('extendedPanelTitle');
    const hintEl = document.getElementById('extendedPanelHint');
    const keyBox = document.getElementById('geminiKeySetupBox');
    const changeKeyBtn = document.getElementById('changeGeminiKeyBtn');
    const listEl = document.getElementById('extendedContentList');

    btn.disabled = true;
    btnText.textContent = '延伸中...';
    if (keyBox) keyBox.classList.add('hidden');
    if (headerEl) headerEl.classList.remove('hidden');
    if (titleEl) titleEl.innerHTML = `<span class="w-2 h-2 rounded-full bg-[#0284C7]"></span><span>延伸靈感推薦</span>`;
    if (hintEl) hintEl.textContent = '';
    if (changeKeyBtn) changeKeyBtn.classList.remove('hidden');
    panel.classList.remove('hidden');
    listEl.innerHTML = `<div class="py-3 flex items-center justify-center gap-2 text-xs font-black text-[#0284C7]"><span class="w-2 h-2 rounded-full bg-[#0284C7] animate-bounce"></span><span class="w-2 h-2 rounded-full bg-[#0284C7] animate-bounce" style="animation-delay:0.15s"></span><span class="w-2 h-2 rounded-full bg-[#0284C7] animate-bounce" style="animation-delay:0.3s"></span><span>正在發想相關內容...</span></div>`;

    const boardTitle = (state.marquee.mainTitle || '幸運扭蛋').trim();
    const todayStr = new Date().toLocaleDateString('zh-TW', { year: 'numeric', month: 'long', day: 'numeric' });
    const systemPrompt = `今天是 ${todayStr}。你是一個即時新聞時事、網路趨勢與同類觀點延伸助手。請務必優先參考近期台灣新聞、話題與 PTT、Dcard、Threads 等論壇討論，延伸出與使用者抽出的扭蛋項目具備「高度主題與情境關聯性」的 4 個全新選項。
核心延伸原則：
1. 所有 4 個延伸項目都必須緊扣「${boardTitle}」與原項目的實際情境。
2. 至少要有 2～3 個明確呼應近期相關新聞事件或時事動態。
3. 禁止字詞接龍，改以「同情境但不同字詞與新觀點」延伸。
4. title 簡短好懂（2～6 字，最多 8 字）；detail 精簡白話（12～22 字）。使用繁體中文，不要使用 emoji。`;
    const userQuery = `今天日期：${todayStr}\n主題看板：「${boardTitle}」\n抽出的扭蛋內容：「${state.currentDrawnItem}」\n請延伸出 4 個高度相關且不同字詞的新選項。`;

    const payload = {
        contents: [{ role: 'user', parts: [{ text: userQuery }] }],
        systemInstruction: { parts: [{ text: systemPrompt }] },
        generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: {
                type: 'OBJECT',
                properties: {
                    suggestions: {
                        type: 'ARRAY',
                        items: {
                            type: 'OBJECT',
                            properties: { title: { type: 'STRING' }, detail: { type: 'STRING' } },
                            required: ['title', 'detail']
                        }
                    }
                },
                required: ['suggestions']
            }
        }
    };

    try {
        let result = null;
        for (let attempt = 0; attempt < 2; attempt++) {
            try {
                result = await callGeminiExtendApi(apiKey, payload, false);
                break;
            } catch (reqErr) {
                const retryable = !reqErr?.status || reqErr.status === 500 || reqErr.status === 502 || reqErr.status === 503 || reqErr.status === 504;
                if (!retryable || attempt === 1) throw reqErr;
                await new Promise((r) => setTimeout(r, 800));
            }
        }
        const parts = result?.candidates?.[0]?.content?.parts || [];
        const rawText = (parts.find((p) => p && !p.thought && typeof p.text === 'string') || parts[0])?.text;
        if (!rawText) throw new Error('Empty response');
        const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
        const items = (JSON.parse(cleaned).suggestions || []).slice(0, 4);
        if (items.length === 0) throw new Error('No suggestions');
        if (!isCurrentReveal()) return;

        state.extendedIdeas = items.map(({ title, detail }) => ({ title, detail }));
        renderExtendedIdeas(state.extendedIdeas);
        syncObs();
        btnText.textContent = '重新延伸';
    } catch (err) {
        if (!isCurrentReveal()) return;
        if (err?.status === 401 || err?.status === 403) {
            setGeminiApiKey('');
            openGeminiKeySetup('這把金鑰好像不太對，再檢查一下有沒有漏複製字喔。');
            btnText.textContent = '延伸內容';
        } else if (err?.status === 429) {
            listEl.innerHTML = `<div class="py-2.5 text-center text-xs font-bold text-[#92400E]">這把金鑰剛剛問太多次了，等一下再試試，或<button type="button" onclick="openGoogleAiModeExtend()" class="underline text-[#0284C7] ml-1 cursor-pointer">去 Google AI 模式找靈感 ↗</button></div>`;
            btnText.textContent = '重試延伸';
        } else {
            listEl.innerHTML = `<div class="py-2.5 text-center text-xs font-bold text-slate-500">剛剛沒順利生出點子，等一下再試試，或<button type="button" onclick="openGoogleAiModeExtend()" class="underline text-[#0284C7] ml-1 cursor-pointer">去 Google AI 模式找靈感 ↗</button></div>`;
            btnText.textContent = '重試延伸';
        }
    } finally {
        if (isCurrentReveal()) btn.disabled = false;
    }
}

function renderExtendedIdeas(items) {
    document.getElementById('extendedPanelTitle').innerHTML = '<span class="w-2 h-2 rounded-full bg-[#0284C7]"></span><span>延伸靈感推薦</span>';
    document.getElementById('extendedContentList').innerHTML = items.map((item) => `
        <div class="bg-white border border-[#132A46] rounded-lg px-2.5 py-2 flex items-center justify-between gap-2 hover:bg-[#E0F2FE]/50 transition-colors">
            <div class="min-w-0">
                <div class="text-xs font-black text-[#132A46] truncate">${escapeHtml(item.title)}</div>
                <div class="text-[11px] font-bold text-slate-500 truncate">${escapeHtml(item.detail)}</div>
            </div>
            <button type="button" onclick="addExtendedIdeaToPool(this, ${escapeHtml(JSON.stringify(item.title)).replace(/"/g, '&quot;')})" class="obs-hide shrink-0 px-2 py-1 rounded-md bg-[#E0F2FE] hover:bg-[#FDE68A] border border-[#132A46] text-[10px] font-black text-[#132A46] transition-colors cursor-pointer">+ 裝入</button>
        </div>
    `).join('');
    document.getElementById('extendedContentPanel').classList.toggle('hidden', items.length === 0);
}

function addExtendedIdeaToPool(btnEl, ideaTitle) {
    if (!ideaTitle) return;
    state.allItems.push(ideaTitle);
    state.availablePool.push(ideaTitle);
    syncItemColors();
    saveStateToStorage();
    renderChamberCapsules(false);
    updateUIControls();
    btnEl.textContent = '已裝入';
    btnEl.disabled = true;
    btnEl.className = 'shrink-0 px-2 py-1 rounded-md bg-[#FDE68A] border border-[#132A46] text-[10px] font-black text-[#132A46] opacity-80';
    showToast(`已將「${ideaTitle}」裝入蛋艙`);
}

// --- 備用：使用 Google AI 模式（免金鑰直接開新分頁） ---
function openGoogleAiModeExtend() {
    if (!state.currentDrawnItem) return;
    const boardTitle = (state.marquee.mainTitle || '幸運扭蛋').trim();
    const drawn = String(state.currentDrawnItem).trim();
    const prompt = `在「${boardTitle}」主題下，我剛抽中了「${drawn}」。請參考近期台灣話題與討論，幫我延伸推薦 4 個同情境但不同字詞的新點子，並各自附上一句簡短理由。`;
    const googleAiUrl = `https://www.google.com/search?udm=50&q=${encodeURIComponent(prompt)}`;
    window.open(googleAiUrl, '_blank', 'noopener,noreferrer');
    showToast('已開啟 Google AI 模式延伸靈感！');
}

function toggleSuperChatMessagePanel() {
    const sc = state.currentDrawnSuperChat; if (!sc) return;
    const keyBox = document.getElementById('geminiKeySetupBox');
    if (keyBox) keyBox.classList.add('hidden');
    const changeKeyBtn = document.getElementById('changeGeminiKeyBtn');
    if (changeKeyBtn) changeKeyBtn.classList.add('hidden');
    document.getElementById('extendedPanelHeader').classList.remove('hidden');
    const srcLabel = sc.sourceLabel || (sc.isSticker ? '超級貼圖' : 'Super Chat');
    document.getElementById('extendedPanelTitle').innerHTML = `<span class="w-2 h-2 rounded-full bg-[#F43F5E]"></span><span>${escapeHtml(sc.author)} 的${escapeHtml(srcLabel)}留言</span>`;
    document.getElementById('extendedPanelHint').textContent = sc.amount;
    const msgText = (sc.message && sc.message.trim()) ? sc.message.trim() : '（此筆贊助未附加文字留言，純贊助支持！）';
    document.getElementById('extendedContentList').innerHTML = `<div class="bg-white border border-[#132A46] rounded-lg p-3 text-xs sm:text-sm font-bold text-[#132A46] leading-relaxed break-words">${escapeHtml(msgText)}</div>`;
    document.getElementById('extendedContentPanel').classList.remove('hidden');
}

let currentScreenshotDataUrl = '', currentScreenshotFileName = 'superchat.png';
const caeloraBrandImg = new Image();
caeloraBrandImg.src = '/brand/caelora-digital-horizontal-reverse.png';
function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}

function captureSuperChatScreenshot() {
    const sc = state.currentDrawnSuperChat; if (!sc) return;
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
    const width = 760, padding = 44, cardX = 28, cardY = 28, cardW = width - cardX * 2;
    const msgText = (sc.message && sc.message.trim()) ? sc.message.trim() : '（此筆贊助未附加文字留言，純贊助支持！）';
    const timestamp = document.getElementById('drawnTimestamp')?.textContent || new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    ctx.font = 'bold 24px "Inter", "Noto Sans TC", sans-serif';
    const maxTextW = cardW - padding * 2, lines = []; let currentLine = '';
    for (const ch of msgText) { const testLine = currentLine + ch; if (ctx.measureText(testLine).width > maxTextW && currentLine.length > 0) { lines.push(currentLine); currentLine = ch; } else currentLine = testLine; }
    if (currentLine) lines.push(currentLine);
    const lineHeight = 36, msgBoxH = Math.max(96, lines.length * lineHeight + 48), cardH = 260 + msgBoxH;
    canvas.width = width; canvas.height = cardH + cardY * 2 + 12;
    ctx.fillStyle = '#FAF7F0'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#132A46'; drawRoundedRect(ctx, cardX + 10, cardY + 10, cardW, cardH, 24); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24); ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#132A46'; ctx.stroke();
    ctx.save(); drawRoundedRect(ctx, cardX, cardY, cardW, 64, 20); ctx.clip(); ctx.fillStyle = '#132A46'; ctx.fillRect(cardX, cardY, cardW, 64); ctx.restore();
    ctx.fillStyle = '#F43F5E'; ctx.beginPath(); ctx.arc(cardX + 34, cardY + 32, 8, 0, Math.PI * 2); ctx.fill();
    const srcLabel = sc.sourceLabel || (sc.isSticker ? '超級貼圖' : 'Super Chat');
    ctx.fillStyle = '#FFFFFF'; ctx.font = '900 22px "Inter", "Noto Sans TC", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText('贊助留言中獎留存', cardX + 54, cardY + 33);
    if (caeloraBrandImg.complete && caeloraBrandImg.naturalWidth > 0) {
        const logoH = 32;
        const logoW = logoH * (caeloraBrandImg.naturalWidth / caeloraBrandImg.naturalHeight);
        ctx.drawImage(caeloraBrandImg, cardX + cardW - 24 - logoW, cardY + (64 - logoH) / 2, logoW, logoH);
    } else {
        ctx.fillStyle = '#FDE68A'; ctx.font = '900 16px ui-monospace, monospace'; ctx.textAlign = 'right'; ctx.fillText('CAELORA DIGITAL', cardX + cardW - 28, cardY + 33);
    }
    ctx.textAlign = 'center'; const centerX = canvas.width / 2;
    ctx.fillStyle = '#132A46'; ctx.font = '900 38px "Inter", "Noto Sans TC", sans-serif'; ctx.fillText(sc.author, centerX, cardY + 124, cardW - 56);
    const badgeText = `${sc.amount} ・ ${srcLabel}`; ctx.font = '900 20px "Inter", "Noto Sans TC", sans-serif';
    const badgeW = ctx.measureText(badgeText).width + 44, badgeX = centerX - badgeW / 2, badgeY = cardY + 154;
    ctx.fillStyle = '#FDE68A'; drawRoundedRect(ctx, badgeX, badgeY, badgeW, 40, 12); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#132A46'; ctx.stroke();
    ctx.fillStyle = '#132A46'; ctx.fillText(badgeText, centerX, badgeY + 21);
    const msgBoxX = cardX + 28, msgBoxY = cardY + 214, msgBoxW = cardW - 56;
    ctx.fillStyle = '#FAF4EA'; drawRoundedRect(ctx, msgBoxX, msgBoxY, msgBoxW, msgBoxH, 16); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#132A46'; ctx.stroke();
    ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = '#132A46'; ctx.font = 'bold 24px "Inter", "Noto Sans TC", sans-serif';
    lines.forEach((line, idx) => ctx.fillText(line, msgBoxX + 24, msgBoxY + 24 + idx * lineHeight));
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#64748B'; ctx.font = 'bold 16px "Inter", "Noto Sans TC", sans-serif'; ctx.fillText(`轉出時間：${timestamp}`, centerX, cardY + cardH - 24);
    const safeAuthor = String(sc.author || 'superchat').replace(/[\\/:*?"<>|]/g, '_');
    const fileName = `SC_${safeAuthor}_${Date.now()}.png`, dataUrl = canvas.toDataURL('image/png');
    currentScreenshotDataUrl = dataUrl; currentScreenshotFileName = fileName;
    openScreenshotPreviewModal(dataUrl, fileName);
}

function openScreenshotPreviewModal(dataUrl, fileName) {
    currentScreenshotDataUrl = dataUrl; currentScreenshotFileName = fileName;
    document.getElementById('screenshotPreviewImg').src = dataUrl;
    const m = document.getElementById('screenshotPreviewModal'); m.classList.remove('hidden'); m.classList.add('flex');
}
function closeScreenshotPreviewModal() { const m = document.getElementById('screenshotPreviewModal'); m.classList.add('hidden'); m.classList.remove('flex'); }
function downloadCurrentScreenshot() {
    if (!currentScreenshotDataUrl) return;
    try { const link = document.createElement('a'); link.download = currentScreenshotFileName; link.href = currentScreenshotDataUrl; link.click(); showToast('已開始儲存贊助紀念卡！'); }
    catch { showToast('儲存失敗，請於圖片上按右鍵另存圖片'); }
}

// --- 開放討論・二次選擇：每次打開都是新的一場，票數與投過票的名單從零開始 ---
const VOTE_CONFIG_KEY = 'gacha_vote_config';
const VOTE_API_KEY_SESSION = 'gacha_vote_yt_key_session';
const VOTE_DRAIN_TIMEOUT_MS = 15000;
const VOTE_CLOCK_TIMEOUT_MS = 2000;
const VOTE_CLOCK_SAMPLES = 6;
const VOTE_CLOCK_MARGIN_MS = 100; // 本站和聊天平台的時鐘也可能差一點
const VOTE_MAX_TIED_NAMES = 3;

const voteConfig = {
    live: false, platform: null, youtubeUrl: '', twitchChannel: '', seconds: 0,
    options: ['就決定是它', '換一個', '再想想'],
    apiKey: '',
    fieldSources: {} // 欄位的值從哪來：'manual' 是在投票視窗手動填的，'sponsor' 是從直播贊助帶入的
};
const voters = new Set();
let votePlatform = 'youtube';
let voteChat = null;
let voteTicker = null;
let voteStartedAt = null;
let voteCutoff = null; // 按下結束或倒數到的時間
let voteClock = null; // 這場的校時結果，見 sampleVoteClock
let voteRenderQueued = false;
let voteSyncTimer = null;

function isVoteRunning() { return ['connecting', 'voting', 'closing'].includes(state.vote.status); }

function loadVoteConfig() {
    try {
        const { live, platform, youtubeUrl, twitchChannel, seconds, options, fieldSources, manualFields } = JSON.parse(localStorage.getItem(VOTE_CONFIG_KEY)) || {};
        voteConfig.live = live === true;
        voteConfig.platform = ['youtube', 'twitch'].includes(platform) ? platform : null;
        if (typeof youtubeUrl === 'string') voteConfig.youtubeUrl = youtubeUrl;
        if (typeof twitchChannel === 'string') voteConfig.twitchChannel = twitchChannel;
        voteConfig.seconds = [30, 60, 180].includes(seconds) ? seconds : 0;
        if (Array.isArray(options)) voteConfig.options = options.filter((t) => typeof t === 'string');
        voteConfig.fieldSources = { ...fieldSources };
        // 舊版只記錄手動填過的欄位
        if (Array.isArray(manualFields)) manualFields.forEach((field) => { voteConfig.fieldSources[field] ??= 'manual'; });
    } catch {}
    try { voteConfig.apiKey = sessionStorage.getItem(VOTE_API_KEY_SESSION) || ''; } catch {}
}

function saveVoteConfig() {
    const { apiKey, ...safeConfig } = voteConfig;
    try {
        localStorage.setItem(VOTE_CONFIG_KEY, JSON.stringify(safeConfig));
    } catch {}
    try {
        sessionStorage.setItem(VOTE_API_KEY_SESSION, apiKey);
    } catch {}
}

// 切回自訂模式會清掉直播贊助的設定，投票從那裡帶入的金鑰也一起清
function forgetSponsorVoteKey() {
    loadVoteConfig();
    if (!voteConfig.apiKey || voteConfig.apiKey !== state.ytConfig.apiKey) return;
    voteConfig.apiKey = '';
    saveVoteConfig();
}

function saveVoteInputs() {
    [
        ['youtubeUrl', 'voteYoutubeInput', state.ytConfig.videoUrlOrId],
        ['apiKey', 'voteApiKeyInput', state.ytConfig.apiKey],
        ['twitchChannel', 'voteTwitchInput', state.ytConfig.twitchChannel]
    ].forEach(([field, inputId, sponsorValue]) => {
        const value = document.getElementById(inputId).value.trim();
        if (value === voteConfig[field]) return;
        voteConfig[field] = value;
        // 清空或填回贊助的值，就恢復自動帶入
        voteConfig.fieldSources[field] = value && value !== sponsorValue ? 'manual' : 'sponsor';
    });
    saveVoteConfig();
}

function openVoteModal() {
    if (!state.isRevealOpen || !state.isCapsuleOpened || state.vote.isOpen) return;
    loadVoteConfig();
    // 直播贊助設定過直播時直接帶入，不用再貼一次；在投票視窗手動填過的不蓋掉
    const prefill = (field, sponsorValue) => {
        const source = voteConfig[field] ? voteConfig.fieldSources[field] : 'sponsor';
        if (source === 'manual') return;
        // 贊助那邊清空時，只清從贊助帶入的值；舊版留下、不知道來源的不動
        if (!sponsorValue && (source !== 'sponsor' || state.appMode !== 'ytSuperChat')) return;
        voteConfig[field] = sponsorValue || '';
        voteConfig.fieldSources[field] = 'sponsor';
        saveVoteConfig();
    };
    prefill('youtubeUrl', state.ytConfig.videoUrlOrId);
    prefill('apiKey', state.ytConfig.apiKey);
    prefill('twitchChannel', state.ytConfig.twitchChannel);
    const platform = voteConfig.platform || state.ytLive.activePlatform || state.ytConfig.platform;
    votePlatform = platform === 'twitch' ? 'twitch' : 'youtube';

    document.getElementById('voteYoutubeInput').value = voteConfig.youtubeUrl;
    document.getElementById('voteApiKeyInput').value = voteConfig.apiKey;
    document.getElementById('voteTwitchInput').value = voteConfig.twitchChannel;
    document.getElementById('voteOptionInput').value = '';
    showVoteBulkEdit(false);
    state.vote.isOpen = true;
    state.vote.live = voteConfig.live;
    state.vote.options = voteConfig.options.map((text) => ({ text, count: 0 }));
    clearVotes();
    renderVote();
    toggleVoteModal(true);
    setVoteBackgroundInert(true);
    document.getElementById('voteModal').firstElementChild.focus({ preventScroll: true });
    syncObs();
}

// 投票開著時，鍵盤不能操作到底下的開蛋結果和機台
function setVoteBackgroundInert(inert) {
    document.getElementById('revealModal').inert = inert;
    document.querySelector('main').inert = inert;
}

function toggleVoteModal(open) {
    const modal = document.getElementById('voteModal');
    modal.classList.toggle('hidden', !open);
    modal.classList.toggle('flex', open);
    document.documentElement.classList.toggle('vote-open', open);
}

function closeVoteModal() {
    disconnectVoteChat();
    state.vote.isOpen = false;
    clearVotes();
    toggleVoteModal(false);
    setVoteBackgroundInert(false);
    document.getElementById('openVoteBtn').focus({ preventScroll: true });
    syncObs();
}

function requestCloseVoteModal() {
    if (!isVoteRunning()) { closeVoteModal(); return; }
    openConfirmModal({ title: '投票還在進行', message: '關閉後會停止計票，這一場的票數不會保留。', confirmText: '結束並關閉', onConfirm: closeVoteModal });
}

function disconnectVoteChat() {
    voteChat?.close();
    voteChat = null;
    clearInterval(voteTicker);
    voteTicker = null;
}

function clearVotes() {
    voters.clear();
    state.vote.options.forEach((option) => { option.count = 0; });
    voteStartedAt = null;
    voteCutoff = null;
    Object.assign(state.vote, { status: 'idle', isDown: false, isIncomplete: false, lastVote: null, endsAt: null });
}

function resetVotes() {
    if (!isVoteRunning()) { clearVotes(); renderVote(); syncObs(); return; }
    openConfirmModal({
        title: '歸零重投', message: '目前的票數會清掉，並重新開始這一場投票。', confirmText: '歸零重投',
        onConfirm: () => { if (state.vote.isOpen) startLiveVote(); }
    });
}

function setVoteLive(live) {
    if (isVoteRunning()) return;
    voteConfig.live = live;
    state.vote.live = live;
    saveVoteConfig();
    clearVotes();
    renderVote();
    syncObs();
}

function setVotePlatform(platform) { votePlatform = platform; voteConfig.platform = platform; saveVoteConfig(); renderVote(); }
function setVoteDuration(seconds) { voteConfig.seconds = seconds; saveVoteConfig(); renderVote(); }

function handleVoteMainAction() {
    if (!state.vote.live) closeVoteModal();
    else if (state.vote.status === 'voting') endLiveVote();
    else if (!isVoteRunning()) startLiveVote();
}

// 用本站回應的 Date 標頭校時。clock 的 low～high 是「伺服器時間減這台電腦時間」的可能範圍，每量一次就縮小
async function sampleVoteClock(clock) {
    try {
        const sentAt = Date.now();
        const res = await fetch(location.pathname, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(VOTE_CLOCK_TIMEOUT_MS) });
        const receivedAt = Date.now();
        const serverAt = Date.parse(res.headers.get('date')); // 只精確到秒，實際時間在這一秒內
        if (!serverAt || receivedAt < sentAt) return;
        const low = serverAt - receivedAt;
        const high = serverAt + 1000 - sentAt;
        // 和之前的範圍對不上，代表其中一次不準，用這次的重新開始
        const isConsistent = low <= clock.high && high >= clock.low;
        Object.assign(clock, {
            low: isConsistent ? Math.max(clock.low, low) : low,
            high: isConsistent ? Math.min(clock.high, high) : high,
            halfTrip: (receivedAt - sentAt) / 2
        });
    } catch {}
}

// 挑預測的換秒瞬間再量，看標頭跳秒了沒，每次約可把範圍減半
async function refineVoteClock(clock) {
    for (let i = 1; i < VOTE_CLOCK_SAMPLES; i++) {
        const { offset } = readVoteClock(clock);
        const arrivesAt = Date.now() + clock.halfTrip + offset;
        await new Promise((resolve) => setTimeout(resolve, 1000 - arrivesAt % 1000));
        if (voteClock !== clock || !isVoteRunning()) return;
        await sampleVoteClock(clock);
    }
}

// 量不到時 isKnown 是 false
function readVoteClock({ low, high }) {
    const isKnown = Number.isFinite(low) && Number.isFinite(high);
    return isKnown ? { isKnown, offset: (low + high) / 2, error: (high - low) / 2 + VOTE_CLOCK_MARGIN_MS } : { isKnown, offset: 0, error: 0 };
}

function startLiveVote() {
    if (!document.getElementById('voteBulkInput').classList.contains('hidden')) toggleVoteBulkEdit(); // 套用還沒按「套用」的編輯
    const useTwitch = votePlatform === 'twitch';
    const target = useTwitch ? extractTwitchChannel(voteConfig.twitchChannel) : extractYoutubeVideoId(voteConfig.youtubeUrl);
    if (state.vote.options.length < 2) { showToast('至少要有 2 個選項才能開始投票'); return; }
    if (!target) { showToast(useTwitch ? '請先貼上正確的 Twitch 頻道網址' : '請先貼上正確的 YouTube 直播網址'); return; }
    if (!useTwitch && !voteConfig.apiKey) { showToast('請先貼上 YouTube API 金鑰'); return; }

    disconnectVoteChat();
    clearVotes();
    const clock = { low: -Infinity, high: Infinity, halfTrip: 0 };
    const clockReady = sampleVoteClock(clock);
    voteClock = clock;
    state.vote.status = 'connecting';
    const handlers = {
        async onReady() {
            state.vote.isDown = false;
            await clockReady;
            if (voteChat !== chat) return;
            // 連上聊天室、校正好時鐘才開始計時；斷線重連時不重新計時
            if (state.vote.status === 'connecting') {
                state.vote.status = 'voting';
                refineVoteClock(clock);
                voteStartedAt = Date.now();
                state.vote.endsAt = voteConfig.seconds ? voteStartedAt + voteConfig.seconds * 1000 : null;
                voteTicker = setInterval(() => {
                    if (state.vote.endsAt && Date.now() >= state.vote.endsAt) endLiveVote();
                    else renderVoteStatus();
                }, 500);
            }
            renderVote();
            syncObs();
        },
        onMessage: receiveChatVote,
        onDown() { state.vote.isDown = true; renderVote(); syncObs(); },
        onFail(message) {
            // 連線中途失效時保留已經收到的票
            const wasVoting = state.vote.status !== 'connecting';
            disconnectVoteChat();
            Object.assign(state.vote, { status: wasVoting ? 'ended' : 'idle', isDown: false, isIncomplete: wasVoting, endsAt: null });
            renderVote();
            syncObs();
            showToast(message);
        }
    };
    const chat = useTwitch ? openTwitchChat(target, handlers) : openYoutubeChat(target, voteConfig.apiKey, handlers);
    voteChat = chat;
    renderVote();
    syncObs();
}

async function endLiveVote() {
    if (state.vote.status !== 'voting') return;
    const chat = voteChat;
    clearInterval(voteTicker);
    voteCutoff = Math.min(Date.now(), state.vote.endsAt || Infinity);
    state.vote.status = 'closing';
    renderVote();
    syncObs();
    voteClock = { ...voteClock }; // 結算都用這一刻的校時結果，還在量的不再影響
    const { isKnown, offset, error } = readVoteClock(voteClock);
    const isDrained = await Promise.race([chat.drain(voteCutoff + offset + error), new Promise((resolve) => setTimeout(resolve, VOTE_DRAIN_TIMEOUT_MS, false))]);
    if (voteChat !== chat) return;
    disconnectVoteChat();
    // 沒校到時用留言到達的時間判斷，最後幾秒的票可能來不及算
    const isComplete = isDrained && isKnown;
    Object.assign(state.vote, { status: 'ended', isDown: false, isIncomplete: !isComplete, endsAt: null });
    renderVote();
    syncObs();
    if (!isComplete) showToast('連線不穩，可能有些票沒有算到');
}

function receiveChatVote({ userId, name, text, at }) {
    const { vote } = state;
    if (vote.status !== 'voting' && vote.status !== 'closing') return;
    // 開始前、截止後才送出的留言不算；截止前送出、晚一點才讀到的照算
    // 校時誤差範圍內的都算，免得漏掉有效的票；沒校到時改看留言到達的時間，不管電腦時鐘準不準都能算票
    const { isKnown, offset, error } = readVoteClock(voteClock);
    const sentAt = isKnown ? at - offset : Date.now();
    const cutoff = voteCutoff ?? vote.endsAt;
    if (sentAt < voteStartedAt - error || (cutoff && sentAt > cutoff + error)) return;
    const number = parseVoteNumber(text);
    const option = vote.options[number - 1];
    if (!option || voters.has(userId)) return;
    voters.add(userId);
    option.count++;
    vote.lastVote = { name, number, text: option.text };
    queueVoteRender();
}

function voteByClick(index) {
    if (state.vote.live || !state.vote.options[index]) return;
    state.vote.options[index].count++;
    renderVote();
    document.querySelectorAll('#voteOptionList button')[index]?.focus({ preventScroll: true });
    queueVoteSync();
}

function queueVoteRender() {
    queueVoteSync();
    if (voteRenderQueued) return;
    voteRenderQueued = true;
    requestAnimationFrame(() => { voteRenderQueued = false; if (state.vote.isOpen) renderVote(); });
}

// 留言爆量時每秒最多同步一次，節省跨瀏覽器連線額度
function queueVoteSync() {
    if (voteSyncTimer) return;
    voteSyncTimer = setTimeout(() => { voteSyncTimer = null; syncObs(); }, 1000);
}

function setVoteOptions(texts) {
    const counts = new Map(state.vote.options.map(({ text, count }) => [text, count]));
    voteConfig.options = texts;
    state.vote.options = texts.map((text) => ({ text, count: counts.get(text) || 0 }));
    saveVoteConfig();
    renderVote();
    syncObs();
}

function addVoteOption(e) {
    e.preventDefault();
    if (isVoteRunning()) return;
    const input = document.getElementById('voteOptionInput');
    const text = input.value.trim();
    if (!text) return;
    if (voteConfig.options.includes(text)) { showToast('這個選項已經有了'); return; }
    input.value = '';
    setVoteOptions([...voteConfig.options, text]);
}

function removeVoteOption(index) { if (!isVoteRunning()) setVoteOptions(voteConfig.options.filter((_, i) => i !== index)); }
function clearVoteOptions() {
    if (isVoteRunning()) return;
    document.getElementById('voteBulkInput').value = '';
    setVoteOptions([]);
}

function showVoteBulkEdit(show) {
    const bulkInput = document.getElementById('voteBulkInput');
    if (show) bulkInput.value = voteConfig.options.join('\n');
    bulkInput.classList.toggle('hidden', !show);
    document.getElementById('voteAddForm').classList.toggle('hidden', show);
    document.getElementById('voteOptionChips').classList.toggle('hidden', show);
    document.getElementById('voteBulkBtn').textContent = show ? '套用' : '批次編輯';
}

function toggleVoteBulkEdit() {
    const bulkInput = document.getElementById('voteBulkInput');
    const isEditing = !bulkInput.classList.contains('hidden');
    if (isEditing) {
        const texts = [...new Set(bulkInput.value.split('\n').map((t) => t.trim().slice(0, 30)).filter(Boolean))];
        setVoteOptions(texts);
    }
    showVoteBulkEdit(!isEditing);
}

function renderVoteStatus() {
    const { live, status, isDown, isIncomplete, endsAt, options } = state.vote;
    const total = options.reduce((sum, option) => sum + option.count, 0);
    let text = '一般點擊投票模式';
    let dot = 'bg-slate-400';
    if (live) {
        if (status === 'connecting') { text = '正在連線聊天室…'; dot = 'bg-[#F59E0B] animate-pulse'; }
        else if (status === 'closing') { text = '正在結算最後的票…'; dot = 'bg-[#F59E0B] animate-pulse'; }
        else if (status === 'ended') { text = `投票結束・共 ${total} 票${isIncomplete ? '（可能有漏票）' : ''}`; dot = 'bg-[#0284C7]'; }
        else if (status === 'voting') {
            const left = endsAt ? Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)) : 0;
            text = `${isDown ? '聊天室重新連線中' : '投票中'}${endsAt ? `・剩 ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : ''}・${total} 票`;
            dot = isDown ? 'bg-[#F59E0B] animate-pulse' : 'bg-[#10B981] animate-pulse';
        } else text = '聊天室投票・尚未開始';
    }
    document.getElementById('voteStatusText').textContent = text;
    document.getElementById('voteStatusDot').className = `w-2 h-2 rounded-full shrink-0 ${dot}`;
}

function renderVote() {
    const { live, status, options, lastVote } = state.vote;
    const running = isVoteRunning();
    const total = options.reduce((sum, option) => sum + option.count, 0);
    const top = options.reduce((max, option) => Math.max(max, option.count), 0);
    const leaders = top > 0 ? options.filter((option) => option.count === top) : [];

    document.getElementById('voteDrawnText').textContent = state.currentDrawnSuperChat ? state.currentDrawnSuperChat.author : state.currentDrawnItem;
    renderVoteStatus();
    let hint = '點選項就能加一票';
    if (live) hint = status === 'ended' ? '投票已結束' : '在聊天室打選項前面的數字投票，每個帳號只算第一票';
    document.getElementById('voteHint').textContent = hint;

    document.getElementById('voteOptionList').innerHTML = options.map(({ text, count }, i) => {
        const percent = total ? Math.round(count / total * 100) : 0;
        const isLeader = count > 0 && count === top;
        const tag = live ? 'div' : 'button';
        return `<${tag} ${live ? '' : `type="button" onclick="voteByClick(${i})"`} class="relative w-full overflow-hidden rounded-xl bg-white border-2 border-[#132A46] shadow-[2px_2px_0_${isLeader ? '#0284C7' : '#132A46'}] text-left ${live ? '' : 'hover:bg-[#FEF3C7] active:translate-y-0.5 cursor-pointer'}">
            <span class="absolute inset-y-0 left-0 ${isLeader ? 'bg-[#BAE6FD]' : 'bg-[#E2E8F0]/70'}" style="width:${percent}%"></span>
            <span class="relative flex items-center gap-2.5 px-3 py-2.5">
                <span class="min-w-6 h-6 px-0.5 rounded-md bg-white border-2 border-[#132A46] flex items-center justify-center text-xs font-black text-[#132A46] shrink-0">${i + 1}</span>
                <span class="flex-1 min-w-0 text-sm font-black text-[#132A46] break-words">${escapeHtml(text)}</span>
                <span class="shrink-0 text-xs font-black text-[#132A46]">${Number(count)} 票 <span class="text-slate-500">(${percent}%)</span></span>
            </span>
        </${tag}>`;
    }).join('') || `<div class="py-4 text-center text-xs font-bold text-slate-400 rounded-xl border border-dashed border-slate-300">還沒有選項${isObsView ? '' : '，請在下方新增'}</div>`;

    const lastLine = document.getElementById('voteLastLine');
    lastLine.classList.toggle('hidden', !lastVote);
    lastLine.textContent = lastVote ? `${lastVote.name} 投給了 #${lastVote.number}「${lastVote.text}」` : '';

    const prefix = status === 'ended' ? '' : '目前';
    let leaderText = '還沒有人投票';
    if (leaders.length === 1) leaderText = `${prefix}最高票：${leaders[0].text}（${top} 票）`;
    else if (leaders.length > 1) {
        const names = leaders.slice(0, VOTE_MAX_TIED_NAMES).map((option) => option.text).join('、');
        leaderText = `${prefix}平手：${names}${leaders.length > VOTE_MAX_TIED_NAMES ? ` 等 ${leaders.length} 項` : ''}（各 ${top} 票）`;
    }
    document.getElementById('voteLeader').textContent = leaderText;
    if (isObsView) return;

    document.getElementById('voteLiveCheckbox').checked = live;
    document.getElementById('voteLiveSwitch').classList.toggle('invisible', running);
    document.getElementById('voteLiveSettings').classList.toggle('hidden', !live || running);
    document.getElementById('voteEditor').classList.toggle('hidden', running);
    document.getElementById('voteResetBtn').classList.toggle('invisible', total === 0);
    ['youtube', 'twitch'].forEach((platform) => {
        const name = platform === 'youtube' ? 'Youtube' : 'Twitch';
        const active = votePlatform === platform;
        const tab = document.getElementById(`voteTab${name}`);
        tab.setAttribute('aria-pressed', String(active));
        tab.classList.toggle('bg-[#132A46]', active);
        tab.classList.toggle('text-[#FDE68A]', active);
        tab.classList.toggle('text-[#132A46]', !active);
        document.getElementById(`votePanel${name}`).classList.toggle('hidden', !active);
    });
    document.querySelectorAll('[data-vote-seconds]').forEach((btn) => {
        const active = Number(btn.dataset.voteSeconds) === voteConfig.seconds;
        btn.setAttribute('aria-pressed', String(active));
        btn.classList.toggle('bg-[#FDE68A]', active);
        btn.classList.toggle('bg-white', !active);
    });
    document.getElementById('voteOptionCount').textContent = `${options.length} 個選項`;
    if (!running) document.getElementById('voteOptionChips').innerHTML = options.map(({ text }, i) => `<span class="inline-flex items-center gap-1 max-w-full pl-2 pr-1 py-0.5 rounded-md bg-white border border-[#132A46]/40 text-[11px] font-black text-[#132A46]"><span class="truncate">${i + 1}. ${escapeHtml(text)}</span><button type="button" onclick="removeVoteOption(${i})" aria-label="刪除 ${escapeHtml(text).replace(/"/g, '&quot;')}" class="shrink-0 w-4 h-4 leading-none text-[#DC2626] cursor-pointer">×</button></span>`).join('');

    const mainBtn = document.getElementById('voteMainBtn');
    mainBtn.disabled = status === 'connecting' || status === 'closing';
    mainBtn.textContent = !live ? '完成' : { idle: '開始投票', connecting: '連線中…', voting: '結束投票', closing: '結算中…', ended: '再投一次' }[status];
    mainBtn.classList.toggle('bg-[#0284C7]', status !== 'voting');
    mainBtn.classList.toggle('hover:bg-[#0369A1]', status !== 'voting');
    mainBtn.classList.toggle('bg-[#EF4444]', status === 'voting');
    mainBtn.classList.toggle('hover:bg-[#DC2626]', status === 'voting');
}

function openMarqueeModal() {
    state.activeMarqueeField = 'main';
    document.getElementById('marqueeSubInput').value = state.marquee.subTitle || '';
    document.getElementById('marqueeMainInput').value = state.marquee.mainTitle || '';
    renderMarqueeBoard();
    const m = document.getElementById('marqueeModal'); m.classList.remove('hidden'); m.classList.add('flex');
}
function closeMarqueeModal() { const m = document.getElementById('marqueeModal'); m.classList.add('hidden'); m.classList.remove('flex'); }
function saveAndCloseMarqueeModal() { updateMarqueePreview(); closeMarqueeModal(); showToast('看板已更新'); }
function setActiveMarqueeField(field) { state.activeMarqueeField = field === 'sub' ? 'sub' : 'main'; }
function insertMarqueeEmoji(emoji) {
    const inputEl = document.getElementById(state.activeMarqueeField === 'sub' ? 'marqueeSubInput' : 'marqueeMainInput');
    if (!inputEl) return;
    const maxLen = parseInt(inputEl.getAttribute('maxlength') || '24', 10);
    const start = inputEl.selectionStart ?? inputEl.value.length, end = inputEl.selectionEnd ?? inputEl.value.length;
    const nextVal = inputEl.value.slice(0, start) + emoji + inputEl.value.slice(end);
    if (nextVal.length <= maxLen) { inputEl.value = nextVal; inputEl.focus(); updateMarqueePreview(); }
    else showToast('已達看板字數上限');
}
function updateMarqueePreview() {
    state.marquee.subTitle = document.getElementById('marqueeSubInput').value;
    state.marquee.mainTitle = document.getElementById('marqueeMainInput').value;
    renderMarqueeBoard(); saveStateToStorage();
}

function openSettingsModal() {
    state.isBulkEditing = false;
    document.getElementById('itemListContainer').classList.remove('hidden');
    document.getElementById('bulkEditContainer').classList.add('hidden');
    document.getElementById('bulkToggleBtn').textContent = '批量編輯';
    document.getElementById('autoRefillCheckbox').checked = !state.removeAfterDraw;
    renderSettingsList();
    const m = document.getElementById('settingsModal'); m.classList.remove('hidden'); m.classList.add('flex');
}
function closeSettingsModal() { const m = document.getElementById('settingsModal'); m.classList.add('hidden'); m.classList.remove('flex'); }
function saveAndCloseSettings() { if (state.isBulkEditing) applyBulkText(); saveStateToStorage(); renderChamberCapsules(false); updateUIControls(); closeSettingsModal(); showToast('設定已儲存'); }
function renderSettingsList() {
    const container = document.getElementById('itemListContainer');
    document.getElementById('modalItemCount').textContent = `${state.availablePool.length} / ${state.allItems.length} 顆`;
    const histEl = document.getElementById('historySummaryText');
    histEl.textContent = state.history.length === 0 ? '無' : state.history.slice(0, 3).map((h) => h.text).join('、') + (state.history.length > 3 ? ` 等 ${state.history.length} 顆` : '');
    if (state.allItems.length === 0) { container.innerHTML = `<div class="text-center py-8 text-xs font-bold text-slate-400">目前沒有扭蛋內容</div>`; return; }
    container.innerHTML = state.allItems.map((item, idx) => {
        const isRemaining = state.availablePool.includes(item);
        return `<div class="flex items-center justify-between gap-2 bg-[#FAF4EA] hover:bg-[#E0F2FE]/60 px-3 py-2 rounded-xl border border-[#132A46] transition-colors">
            <div class="flex items-center gap-2 min-w-0">
                <span class="w-5 h-5 rounded-full bg-white text-[#132A46] text-[10px] font-black flex items-center justify-center border border-[#132A46] shrink-0">${idx + 1}</span>
                <span class="text-sm font-bold text-[#132A46] truncate ${(!isRemaining && state.removeAfterDraw) ? 'line-through text-slate-400' : ''}">${escapeHtml(item)}</span>
            </div>
            <button type="button" onclick="deleteItem(${idx})" class="w-7 h-7 rounded-lg hover:bg-[#EF4444] text-slate-600 hover:text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer" title="刪除">×</button>
        </div>`;
    }).join('');
}
function addSingleItem(e) {
    e.preventDefault(); const input = document.getElementById('newItemInput'); const val = input.value.trim(); if (!val) return;
    if (state.isBulkEditing) applyBulkText();
    state.allItems.push(val); state.availablePool.push(val); syncItemColors(); input.value = '';
    if (state.isBulkEditing) document.getElementById('bulkTextarea').value = state.allItems.join('\n');
    renderSettingsList(); renderChamberCapsules(false); updateUIControls(); saveStateToStorage(); showToast(`已新增「${val}」`);
}
function deleteItem(index) {
    const removed = state.allItems.splice(index, 1)[0]; const poolIdx = state.availablePool.indexOf(removed);
    if (poolIdx !== -1) state.availablePool.splice(poolIdx, 1);
    renderSettingsList(); renderChamberCapsules(false); updateUIControls(); saveStateToStorage();
}
function toggleBulkEdit() {
    state.isBulkEditing = !state.isBulkEditing;
    const listEl = document.getElementById('itemListContainer'), bulkEl = document.getElementById('bulkEditContainer'), toggleBtn = document.getElementById('bulkToggleBtn');
    if (state.isBulkEditing) { document.getElementById('bulkTextarea').value = state.allItems.join('\n'); listEl.classList.add('hidden'); bulkEl.classList.remove('hidden'); bulkEl.classList.add('flex'); toggleBtn.textContent = '清單檢視'; }
    else { applyBulkText(); bulkEl.classList.add('hidden'); bulkEl.classList.remove('flex'); listEl.classList.remove('hidden'); toggleBtn.textContent = '批量編輯'; renderSettingsList(); }
}
function applyBulkText() {
    const lines = document.getElementById('bulkTextarea').value.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);
    // 已經轉出的項目維持轉出，不會因為批量編輯又回到蛋艙
    const drawn = [...state.allItems];
    state.availablePool.forEach((item) => { const i = drawn.indexOf(item); if (i !== -1) drawn.splice(i, 1); });
    state.allItems = lines;
    state.availablePool = lines.filter((item) => { const i = drawn.indexOf(item); if (i === -1) return true; drawn.splice(i, 1); return false; });
    syncItemColors(); renderChamberCapsules(false); updateUIControls();
}
function applyPreset(key) {
    const items = PRESETS[key]; if (!items) return;
    state.allItems = [...items]; state.availablePool = [...items]; state.itemColors = {}; syncItemColors(); state.history = [];
    if (state.isBulkEditing) document.getElementById('bulkTextarea').value = state.allItems.join('\n');
    renderSettingsList(); renderChamberCapsules(false); updateUIControls(); saveStateToStorage(); showToast('已套用範本');
}
function quickToggleAutoRefill() {
    const nextUnlimited = state.removeAfterDraw; state.removeAfterDraw = !nextUnlimited;
    if (nextUnlimited) state.availablePool = [...state.allItems];
    const cb = document.getElementById('autoRefillCheckbox'); if (cb) cb.checked = nextUnlimited;
    renderSettingsList(); renderChamberCapsules(false); updateUIControls(); saveStateToStorage();
    showToast(nextUnlimited ? '已開啟「無限填裝」並補滿蛋艙' : '已切換為「轉出不放回」');
}
function toggleAutoRefillMode() {
    const isAuto = document.getElementById('autoRefillCheckbox').checked; state.removeAfterDraw = !isAuto;
    if (isAuto) state.availablePool = [...state.allItems];
    renderSettingsList(); renderChamberCapsules(false); updateUIControls(); saveStateToStorage();
}
function resetAllPool() { state.availablePool = [...state.allItems]; state.history = []; renderSettingsList(); renderChamberCapsules(false); updateUIControls(); saveStateToStorage(); showToast('已補滿全部扭蛋'); }
function clearAllCustomPool() {
    if (state.allItems.length === 0 && state.availablePool.length === 0) { showToast('目前蛋艙已是空的'); return; }
    openConfirmModal({
        title: '確認清空全部扭蛋', message: `即將清空全部 ${state.allItems.length} 顆扭蛋項目！`, confirmText: '確定清空',
        onConfirm: () => { state.allItems = []; state.availablePool = []; state.itemColors = {}; if (state.isBulkEditing) document.getElementById('bulkTextarea').value = ''; renderSettingsList(); renderChamberCapsules(false); updateUIControls(); saveStateToStorage(); showToast('已清空全部扭蛋項目'); }
    });
}

function openHistoryModal() { renderHistoryModalList(); const m = document.getElementById('historyModal'); m.classList.remove('hidden'); m.classList.add('flex'); }
function closeHistoryModal() { const m = document.getElementById('historyModal'); m.classList.add('hidden'); m.classList.remove('flex'); }
function setHistorySort(sortType) { state.historySort = sortType === 'oldest' ? 'oldest' : 'newest'; renderHistoryModalList(); }
function clearHistoryRecords() {
    const activeHistory = getActiveHistory();
    if (activeHistory.length === 0) { showToast('目前沒有可清空的紀錄'); return; }
    openConfirmModal({
        title: '確認清空轉出紀錄', message: `即將清空目前 ${activeHistory.length} 筆轉出紀錄！`, confirmText: '確定清空',
        onConfirm: () => { if (state.appMode === 'ytSuperChat') state.ytHistory = []; else state.history = []; saveStateToStorage(); updateUIControls(); renderHistoryModalList(); showToast('已清空轉出紀錄'); }
    });
}
function renderHistoryModalList() {
    const listEl = document.getElementById('historyModalList');
    const badgeEl = document.getElementById('historyModalCountBadge');
    const newestBtn = document.getElementById('sortNewestBtn'), oldestBtn = document.getElementById('sortOldestBtn');
    const isOldest = state.historySort === 'oldest';
    if (newestBtn && oldestBtn) {
        newestBtn.className = !isOldest ? 'px-2.5 py-1 rounded-md text-xs font-black transition-all bg-[#132A46] text-white cursor-pointer' : 'px-2.5 py-1 rounded-md text-xs font-black transition-all text-[#132A46] hover:bg-[#E0F2FE]/60 cursor-pointer';
        oldestBtn.className = isOldest ? 'px-2.5 py-1 rounded-md text-xs font-black transition-all bg-[#132A46] text-white cursor-pointer' : 'px-2.5 py-1 rounded-md text-xs font-black transition-all text-[#132A46] hover:bg-[#E0F2FE]/60 cursor-pointer';
    }
    const activeHistory = getActiveHistory(), total = activeHistory.length;
    if (badgeEl) badgeEl.textContent = `${total} 顆`;
    if (total === 0) { listEl.innerHTML = `<div class="h-full min-h-[160px] flex flex-col items-center justify-center text-center py-8 text-slate-400"><span class="text-xs font-black">目前還沒有任何轉出紀錄</span></div>`; return; }
    const mapped = activeHistory.map((item, idx) => ({ ...item, drawOrder: total - idx, isLatest: idx === 0 }));
    const orderedList = isOldest ? [...mapped].reverse() : mapped;
    if (state.appMode === 'ytSuperChat') {
        listEl.innerHTML = orderedList.map((entry) => `<div class="px-3 py-2.5 rounded-xl border ${entry.isLatest ? 'bg-[#FDE68A]/55 border-[#132A46]' : 'bg-[#FAF4EA] border-[#132A46]/35'} space-y-1"><div class="flex items-center justify-between gap-2"><div class="flex items-center gap-2 min-w-0"><span class="px-2 py-0.5 rounded-md bg-white border border-[#132A46] text-[10px] font-black text-[#132A46] shrink-0">#${entry.drawOrder}</span><span class="text-sm font-black text-[#132A46] truncate">${escapeHtml(entry.author)}</span><span class="px-1.5 py-0.5 rounded bg-[#E0F2FE] border border-[#132A46]/40 text-[10px] font-black text-[#0284C7] shrink-0">${escapeHtml(entry.amount)}</span>${returnedTag(entry)}</div><span class="text-[11px] font-bold text-slate-500 shrink-0">${escapeHtml(entry.time)}</span></div><div class="text-xs font-bold text-slate-600 pl-1 break-words">${escapeHtml(entry.message || '（純贊助支持）')}</div></div>`).join('');
    } else {
        listEl.innerHTML = orderedList.map((entry) => `<div class="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border ${entry.isLatest ? 'bg-[#FDE68A]/55 border-[#132A46]' : 'bg-[#FAF4EA] border-[#132A46]/35'}"><div class="flex items-center gap-2.5 min-w-0"><span class="px-2 py-0.5 rounded-md bg-white border border-[#132A46] text-[10px] font-black text-[#132A46] shrink-0">#${entry.drawOrder}</span><span class="text-sm font-black text-[#132A46] truncate">${escapeHtml(entry.text)}</span>${returnedTag(entry)}</div><span class="text-[11px] font-bold text-slate-500 shrink-0">${escapeHtml(entry.time)}</span></div>`).join('');
    }
}

const YT_CURRENCY_META = {
    TWD: { code: 'TWD', symbol: 'NT$', rateToTwd: 1, decimals: 0, presets: [0, 30, 75, 150, 300, 750, 1500] },
    USD: { code: 'USD', symbol: '$', rateToTwd: 32, decimals: 2, presets: [0, 2, 5, 10, 20, 50] },
    JPY: { code: 'JPY', symbol: '¥', rateToTwd: 0.21, decimals: 0, presets: [0, 200, 500, 1000, 2000, 5000] },
    HKD: { code: 'HKD', symbol: 'HK$', rateToTwd: 4.1, decimals: 0, presets: [0, 10, 25, 50, 100, 250] }
};
// 只用來換算的其他幣別（1 單位約等於多少 TWD，2026-12-29 參考匯率），不能選為基準幣別
const EXTRA_RATES_TO_TWD = {
    EUR: 35.3, GBP: 42.2, CNY: 4.96, KRW: 0.0248, SGD: 25.4, MYR: 7.94, THB: 0.971, PHP: 0.514,
    IDR: 0.00179, VND: 0.00127, INR: 0.353, AUD: 21.5, NZD: 17.8, CAD: 23, CHF: 38.2, MOP: 4.1,
    SEK: 3.14, NOK: 3.33, DKK: 4.72, PLN: 7.95, CZK: 1.44, HUF: 0.0965, RUB: 0.402, TRY: 0.64,
    BRL: 5.82, MXN: 1.67, CLP: 0.0325, ARS: 0.0203, COP: 0.00968, PEN: 9.47,
    ILS: 9.96, AED: 9.01, SAR: 8.82, ZAR: 1.85
};
function getRateToTwd(code) { return YT_CURRENCY_META[code]?.rateToTwd ?? EXTRA_RATES_TO_TWD[code]; }
function getYtCurrencyMeta(code) { return YT_CURRENCY_META[code] || YT_CURRENCY_META.TWD; }
function sanitizeYtAmountInput(rawVal, code) { const m = getYtCurrencyMeta(code); const n = Math.max(0, Number(rawVal) || 0); return m.decimals > 0 ? Math.round(n * 100) / 100 : Math.floor(n); }
function formatYtAmount(amount, code) { const m = getYtCurrencyMeta(code); const n = Number(amount) || 0; return `${m.symbol} ${m.decimals > 0 ? n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: m.decimals }) : Math.round(n).toLocaleString('en-US')}`; }
function renderYtAmountPresets() {
    const container = document.getElementById('ytMinAmountPresets'), currencyEl = document.getElementById('ytCurrencySelect'), minInput = document.getElementById('ytMinAmountInput');
    if (!container || !currencyEl || !minInput) return;
    const meta = getYtCurrencyMeta(currencyEl.value), curVal = sanitizeYtAmountInput(minInput.value, meta.code);
    container.innerHTML = meta.presets.map((val) => `<button type="button" onclick="setYtMinAmountPreset(${val})" class="px-2 py-0.5 rounded-md border border-[#132A46] text-[10px] font-black transition-colors cursor-pointer ${Math.abs(curVal - val) < 1e-6 ? 'bg-[#132A46] text-[#FDE68A]' : 'bg-white hover:bg-[#FDE68A] text-[#132A46]'}">${val === 0 ? '不限' : val.toLocaleString('en-US')}</button>`).join('');
}
function updateYtDuplicateCardUI() {
    const cb = document.getElementById('ytAllowDuplicateCheckbox'), card = document.getElementById('ytAllowDuplicateCard'), iconBox = document.getElementById('ytAllowDuplicateIconBox'), hint = document.getElementById('ytAllowDuplicateHint'), track = document.getElementById('ytAllowDuplicateSwitchTrack'), thumb = document.getElementById('ytAllowDuplicateSwitchThumb'), badge = document.getElementById('ytAllowDuplicateStatusBadge');
    if (!cb || !card) return;
    if (cb.checked) {
        card.className = 'flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#FEF3C7] border-2 border-[#132A46] shadow-[3px_3px_0px_#132A46] cursor-pointer transition-all hover:-translate-y-0.5 select-none';
        if (iconBox) iconBox.className = 'w-8 h-8 rounded-xl bg-[#F59E0B] border-[1.5px] border-[#132A46] flex items-center justify-center text-white shrink-0 mt-0.5 transition-colors';
        if (hint) hint.textContent = '預設開啟：同一觀眾多次斗內或倍數加碼時，可重複裝入蛋艙。';
        if (track) track.className = 'relative flex items-center w-11 h-6 p-0.5 rounded-full bg-[#F59E0B] border-2 border-[#132A46] transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[#0284C7]';
        if (thumb) thumb.style.transform = 'translateX(20px)';
        if (badge) { badge.textContent = '可重複入蛋'; badge.className = 'px-1.5 py-0.5 rounded border border-[#132A46] bg-[#F59E0B] text-[9px] font-black text-white leading-none whitespace-nowrap'; }
    } else {
        card.className = 'flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F1F5F9] border-2 border-[#132A46] shadow-[3px_3px_0px_#132A46] cursor-pointer transition-all hover:-translate-y-0.5 select-none';
        if (iconBox) iconBox.className = 'w-8 h-8 rounded-xl bg-white border-[1.5px] border-[#132A46] flex items-center justify-center text-[#132A46] shrink-0 mt-0.5 transition-colors';
        if (hint) hint.textContent = '已關閉：待抽名單內每人限 1 顆，避免重複入蛋或洗版。';
        if (track) track.className = 'relative flex items-center w-11 h-6 p-0.5 rounded-full bg-slate-300 border-2 border-[#132A46] transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[#0284C7]';
        if (thumb) thumb.style.transform = 'translateX(0px)';
        if (badge) { badge.textContent = '每人限 1 顆'; badge.className = 'px-1.5 py-0.5 rounded border border-[#132A46] bg-white text-[9px] font-black text-[#132A46] leading-none whitespace-nowrap'; }
    }
}
function updateYtAmountRuleUI() {
    const currencyEl = document.getElementById('ytCurrencySelect'), prefixEl = document.getElementById('ytCurrencySymbolPrefix'), minInput = document.getElementById('ytMinAmountInput'), clearBtn = document.getElementById('ytMinAmountClearBtn'), headerBadge = document.getElementById('ytAmountHeaderBadge'), modeEl = document.getElementById('ytAmountModeSelect'), maxWrap = document.getElementById('ytMaxBallsWrap'), maxInput = document.getElementById('ytMaxBallsInput'), foreignEl = document.getElementById('ytForeignCurrencyModeSelect'), dupCb = document.getElementById('ytAllowDuplicateCheckbox'), summaryEl = document.getElementById('ytAmountRuleSummary');
    if (!currencyEl || !minInput || !modeEl || !foreignEl || !summaryEl) return;
    const meta = getYtCurrencyMeta(currencyEl.value), minAmount = sanitizeYtAmountInput(minInput.value, meta.code), amountMode = modeEl.value === 'perThreshold' ? 'perThreshold' : 'flat', maxBalls = Math.max(1, Math.min(50, Math.floor(Number(maxInput?.value) || 10))), foreignMode = foreignEl.value === 'sameOnly' ? 'sameOnly' : 'convert', allowDup = Boolean(dupCb?.checked);
    if (prefixEl) prefixEl.textContent = meta.symbol;
    minInput.step = meta.decimals > 0 ? '0.01' : '1';
    if (clearBtn) clearBtn.classList.toggle('hidden', minAmount <= 0);
    if (headerBadge) headerBadge.textContent = minAmount > 0 ? `滿 ${formatYtAmount(minAmount, meta.code)}` : '不限金額';
    const enableMax = minAmount > 0 && amountMode === 'perThreshold';
    if (maxWrap) maxWrap.classList.toggle('opacity-50', !enableMax);
    if (maxInput) maxInput.disabled = !enableMax;
    renderYtAmountPresets();
    const fDesc = foreignMode === 'sameOnly' ? `僅接受 ${meta.code} 幣別` : '外幣依參考匯率換算判斷';
    if (minAmount <= 0) { summaryEl.textContent = `規則預覽：不限金額${foreignMode === 'sameOnly' ? `，僅接受 ${meta.code} 幣別` : '與幣別'}，每筆贊助留言皆裝入 1 顆扭蛋。${amountMode === 'perThreshold' ? '⚠ 倍數加碼需要先設定最低單筆門檻才會生效。' : ''}`; summaryEl.className = 'px-2.5 py-2 rounded-lg bg-[#E0F2FE]/70 border border-[#132A46]/35 text-[10px] font-black text-[#132A46] leading-relaxed'; return; }
    if (amountMode === 'perThreshold' && !allowDup) { summaryEl.textContent = `規則預覽：單筆滿 ${formatYtAmount(minAmount, meta.code)} 可入蛋（${fDesc}）。⚠ 因下方未開啟「允許重複入蛋」，目前單筆仍僅計 1 顆。`; summaryEl.className = 'px-2.5 py-2 rounded-lg bg-[#FEF3C7] border border-[#D97706] text-[10px] font-black text-[#92400E] leading-relaxed'; return; }
    summaryEl.textContent = amountMode === 'perThreshold' ? `規則預覽：每滿 ${formatYtAmount(minAmount, meta.code)} 裝入 1 顆（單筆上限 ${maxBalls} 顆；${fDesc}）。例：單筆 ${formatYtAmount(minAmount * 3, meta.code)} 裝入 ${Math.min(3, maxBalls)} 顆。` : `規則預覽：單筆滿 ${formatYtAmount(minAmount, meta.code)} 裝入 1 顆扭蛋，金額再高也是 1 顆（${fDesc}）。要依金額加顆數，請將入蛋計算方式改為「依門檻倍數加碼」。`;
    summaryEl.className = 'px-2.5 py-2 rounded-lg bg-[#E0F2FE]/70 border border-[#132A46]/35 text-[10px] font-black text-[#132A46] leading-relaxed';
}
function setYtMinAmountPreset(amount) { const i = document.getElementById('ytMinAmountInput'); if (i) { i.value = amount; updateYtAmountRuleUI(); saveYtConfigInputs(); } }
function handleYtCurrencyChange() { const i = document.getElementById('ytMinAmountInput'), c = document.getElementById('ytCurrencySelect'); if (i && c) i.value = sanitizeYtAmountInput(i.value, c.value); updateYtAmountRuleUI(); saveYtConfigInputs(); }
function handleYtAmountFieldInput() { updateYtAmountRuleUI(); saveYtConfigInputs(); }
function handleYtAllowDuplicateChange() { updateYtDuplicateCardUI(); updateYtAmountRuleUI(); saveYtConfigInputs(); }

function setLivePlatform(platform) {
    const valid = platform === 'twitch' ? 'twitch' : (platform === 'ecpay' ? 'ecpay' : 'youtube');
    state.ytConfig.platform = valid;

    const tabs = [
        { key: 'youtube', btn: 'liveTabYoutube', panel: 'livePanelYoutube' },
        { key: 'twitch', btn: 'liveTabTwitch', panel: 'livePanelTwitch' },
        { key: 'ecpay', btn: 'liveTabEcpay', panel: 'livePanelEcpay' }
    ];
    tabs.forEach((t) => {
        const active = t.key === valid;
        const btnEl = document.getElementById(t.btn);
        const panelEl = document.getElementById(t.panel);
        if (btnEl) {
            btnEl.setAttribute('aria-selected', String(active));
            btnEl.className = active
                ? 'py-1.5 px-2 rounded-lg text-[11px] font-black transition-all bg-[#132A46] text-[#FDE68A] shadow-xs cursor-pointer'
                : 'py-1.5 px-2 rounded-lg text-[11px] font-black transition-all text-[#132A46]/75 hover:bg-white/70 cursor-pointer';
        }
        if (panelEl) panelEl.classList.toggle('hidden', !active);
    });

    updateYtModalStatusUI();
    saveStateToStorage();
}

function toggleEcpayUrlVisibility() {
    const input = document.getElementById('ecpayUrlInput');
    if (!input) return;
    const isHidden = input.type === 'password';
    input.type = isHidden ? 'text' : 'password';
    document.getElementById('ecpayUrlEyeShow')?.classList.toggle('hidden', isHidden);
    document.getElementById('ecpayUrlEyeHide')?.classList.toggle('hidden', !isHidden);
}

function openYtConfigModal() {
    document.getElementById('ytVideoInput').value = state.ytConfig.videoUrlOrId || '';
    const apiKeyInput = document.getElementById('ytApiKeyInput');
    apiKeyInput.value = state.ytConfig.apiKey || ''; apiKeyInput.type = 'password';
    document.getElementById('ytApiKeyEyeShow')?.classList.remove('hidden');
    document.getElementById('ytApiKeyEyeHide')?.classList.add('hidden');
    const twitchInput = document.getElementById('twitchChannelInput');
    if (twitchInput) twitchInput.value = state.ytConfig.twitchChannel || '';
    const ecpayInput = document.getElementById('ecpayUrlInput');
    if (ecpayInput) {
        ecpayInput.value = state.ytConfig.ecpayUrl || '';
        ecpayInput.type = 'password';
    }
    document.getElementById('ecpayUrlEyeShow')?.classList.remove('hidden');
    document.getElementById('ecpayUrlEyeHide')?.classList.add('hidden');

    const curCode = YT_CURRENCY_META[state.ytConfig.currency] ? state.ytConfig.currency : 'TWD';
    document.getElementById('ytCurrencySelect').value = curCode;
    document.getElementById('ytMinAmountInput').value = sanitizeYtAmountInput(state.ytConfig.minAmount, curCode);
    document.getElementById('ytAmountModeSelect').value = state.ytConfig.amountMode === 'perThreshold' ? 'perThreshold' : 'flat';
    document.getElementById('ytMaxBallsInput').value = Math.max(1, Math.min(50, Math.floor(Number(state.ytConfig.maxBallsPerSc) || 10)));
    document.getElementById('ytForeignCurrencyModeSelect').value = state.ytConfig.foreignCurrencyMode === 'sameOnly' ? 'sameOnly' : 'convert';
    document.getElementById('ytDurationMinutesInput').value = Number(state.ytConfig.durationMinutes) || 0;
    document.getElementById('ytAllowDuplicateCheckbox').checked = state.ytConfig.allowDuplicateUser !== false;
    setLivePlatform(state.ytLive.activePlatform || state.ytConfig.platform || 'youtube');
    updateYtDuplicateCardUI(); updateYtAmountRuleUI(); updateYtModalStatusUI();
    const m = document.getElementById('ytConfigModal'); m.classList.remove('hidden'); m.classList.add('flex');
}
function toggleYtApiKeyVisibility() {
    const input = document.getElementById('ytApiKeyInput'); const isHidden = input.type === 'password';
    input.type = isHidden ? 'text' : 'password';
    document.getElementById('ytApiKeyEyeShow')?.classList.toggle('hidden', isHidden);
    document.getElementById('ytApiKeyEyeHide')?.classList.toggle('hidden', !isHidden);
}
function closeYtConfigModal() { const m = document.getElementById('ytConfigModal'); m.classList.add('hidden'); m.classList.remove('flex'); }
function openYtPoolModal() { renderYtQueuePreview(); const m = document.getElementById('ytPoolModal'); m.classList.remove('hidden'); m.classList.add('flex'); }
function closeYtPoolModal() { const m = document.getElementById('ytPoolModal'); m.classList.add('hidden'); m.classList.remove('flex'); }

function saveYtConfigInputs() {
    state.ytConfig.videoUrlOrId = document.getElementById('ytVideoInput').value.trim();
    state.ytConfig.apiKey = document.getElementById('ytApiKeyInput').value.trim();
    const twitchInput = document.getElementById('twitchChannelInput');
    if (twitchInput) state.ytConfig.twitchChannel = twitchInput.value.trim();
    const ecpayInput = document.getElementById('ecpayUrlInput');
    if (ecpayInput) state.ytConfig.ecpayUrl = ecpayInput.value.trim();
    const curCode = document.getElementById('ytCurrencySelect').value || 'TWD';
    state.ytConfig.currency = YT_CURRENCY_META[curCode] ? curCode : 'TWD';
    state.ytConfig.minAmount = sanitizeYtAmountInput(document.getElementById('ytMinAmountInput').value, state.ytConfig.currency);
    state.ytConfig.amountMode = document.getElementById('ytAmountModeSelect').value === 'perThreshold' ? 'perThreshold' : 'flat';
    state.ytConfig.maxBallsPerSc = Math.max(1, Math.min(50, Math.floor(Number(document.getElementById('ytMaxBallsInput').value) || 10)));
    state.ytConfig.foreignCurrencyMode = document.getElementById('ytForeignCurrencyModeSelect').value === 'sameOnly' ? 'sameOnly' : 'convert';
    const dur = Math.max(0, Math.floor(Number(document.getElementById('ytDurationMinutesInput').value) || 0));
    const durationChanged = dur !== (Number(state.ytConfig.durationMinutes) || 0);
    state.ytConfig.durationMinutes = dur;
    // 連線中改時間：從現在重新倒數，改成 0 則取消限時
    if (durationChanged && state.ytLive.isConnected) restartYtCountdown();
    if (dur === 0 && !state.ytLive.isConnected) { state.ytLive.isExpired = false; state.ytLive.endTime = null; }
    state.ytConfig.allowDuplicateUser = document.getElementById('ytAllowDuplicateCheckbox').checked === true;
    saveStateToStorage(); updateYtCountdownDisplay();
}
function setYtDurationPreset(minutes) { const i = document.getElementById('ytDurationMinutesInput'); if (i) { i.value = minutes; saveYtConfigInputs(); } }
function startYtCountdown() {
    rememberLive(state.ytLive.activePlatform);
    setNotice('live', false);
    restartYtCountdown();
}
function restartYtCountdown() {
    if (state.ytLive.countdownTimer) { clearInterval(state.ytLive.countdownTimer); state.ytLive.countdownTimer = null; }
    state.ytLive.isExpired = false;
    const mins = Math.max(0, Math.floor(Number(state.ytConfig.durationMinutes) || 0));
    if (mins > 0) { state.ytLive.endTime = Date.now() + mins * 60 * 1000; state.ytLive.countdownTimer = setInterval(updateYtCountdownDisplay, 1000); }
    else state.ytLive.endTime = null;
    updateYtCountdownDisplay();
}
function updateYtCountdownDisplay() {
    const dashboard = document.getElementById('ytCountdownDashboard'); if (!dashboard) return;
    if (state.appMode !== 'ytSuperChat' || (!state.ytLive.endTime && !state.ytLive.isExpired)) { dashboard.classList.add('hidden'); return; }
    dashboard.classList.remove('hidden');
    const dotEl = document.getElementById('ytDashboardDot'), statusLabel = document.getElementById('ytDashboardStatusLabel'), timeDisplay = document.getElementById('ytDashboardTimeDisplay');
    if (state.ytLive.isExpired) {
        dotEl.className = 'w-2 h-2 rounded-full bg-[#FB7185] shrink-0'; statusLabel.textContent = '限時已截止・仍可轉出剩餘扭蛋'; timeDisplay.textContent = '00:00:00';
        timeDisplay.className = 'relative z-10 font-mono text-2xl sm:text-[26px] font-black tracking-widest text-[#FB7185] tabular-nums leading-none drop-shadow-[0_0_8px_rgba(251,113,133,0.45)] shrink-0'; return;
    }
    const remainingMs = state.ytLive.endTime - Date.now();
    if (remainingMs <= 0) { handleYtCountdownExpired(); return; }
    const totalSeconds = Math.ceil(remainingMs / 1000);
    timeDisplay.textContent = [Math.floor(totalSeconds / 3600), Math.floor((totalSeconds % 3600) / 60), totalSeconds % 60].map((n) => String(n).padStart(2, '0')).join(':');
    const isLow = totalSeconds <= 60;
    dotEl.className = `w-2 h-2 rounded-full ${isLow ? 'bg-[#FB7185]' : 'bg-[#10B981]'} animate-pulse shrink-0`;
    statusLabel.textContent = isLow ? '即將截止接收贊助留言' : '限時串接倒數中';
    timeDisplay.className = `relative z-10 font-mono text-2xl sm:text-[26px] font-black tracking-widest ${isLow ? 'text-[#FB7185] drop-shadow-[0_0_8px_rgba(251,113,133,0.45)]' : 'text-[#FDE68A] drop-shadow-[0_0_8px_rgba(253,230,138,0.45)]'} tabular-nums leading-none shrink-0`;
}
function simulateYtCountdownTest(seconds = 15) {
    if (state.ytLive.countdownTimer) clearInterval(state.ytLive.countdownTimer);
    state.ytLive.isConnected = true; state.ytLive.isExpired = false; state.ytLive.endTime = Date.now() + seconds * 1000;
    state.ytLive.countdownTimer = setInterval(updateYtCountdownDisplay, 1000);
    updateYtModalStatusUI(); updateUIControls(); closeYtConfigModal();
    showToast(`已啟動 ${seconds} 秒限時模擬！倒數結束後將停止接收新 SC`);
}
function handleYtCountdownExpired() {
    state.ytLive.isExpired = true; state.ytLive.endTime = null; stopYtLivePolling(true);
    showToast('限時串接時間已到！已停止接收新贊助留言，仍可繼續轉出剩餘扭蛋');
}
function extractYoutubeVideoId(raw) {
    if (!raw) return ''; const t = raw.trim(); if (/^[a-zA-Z0-9_-]{11}$/.test(t)) return t;
    try { const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`); if (u.hostname.includes('youtu.be')) return u.pathname.replace('/', '').slice(0, 11); if (u.searchParams.get('v')) return u.searchParams.get('v').slice(0, 11); const m = u.pathname.match(/\/(?:live|video|embed)\/([a-zA-Z0-9_-]{11})/); if (m) return m[1]; } catch {} return '';
}
function extractTwitchChannel(raw) {
    if (!raw) return '';
    let t = raw.trim();
    if (/^https?:\/\//i.test(t) || /twitch\.tv/i.test(t)) {
        try {
            const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
            const seg = u.pathname.split('/').filter(Boolean)[0] || '';
            t = seg;
        } catch {}
    }
    t = t.replace(/^[@#]/, '').toLowerCase().trim();
    return /^[a-z0-9_]{2,25}$/.test(t) ? t : '';
}
function extractEcpayDonateId(raw) {
    if (!raw) return '';
    const t = raw.trim();
    if (/^[A-Za-z0-9_-]{6,64}$/.test(t)) return t;
    try {
        const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
        const segs = u.pathname.split('/').filter(Boolean);
        const last = segs[segs.length - 1] || '';
        if (/^[A-Za-z0-9_-]{6,64}$/.test(last)) return last;
    } catch {}
    return '';
}
function updateYtModalStatusUI() {
    const titleEl = document.getElementById('ytModalConnTitle'), subEl = document.getElementById('ytModalConnSub'), dotEl = document.getElementById('ytModalConnDot'), btnEl = document.getElementById('ytConnectToggleBtn');
    if (!titleEl || !btnEl) return;
    if (state.ytLive.isConnected) {
        dotEl.className = 'w-2.5 h-2.5 rounded-full bg-[#10B981] animate-pulse shrink-0';
        if (state.ytLive.activePlatform === 'twitch') {
            titleEl.textContent = `已連線至 Twitch 頻道 #${state.ytConfig.twitchChannel ? extractTwitchChannel(state.ytConfig.twitchChannel) : ''}`;
            subEl.textContent = '正在即時監聽 Twitch 聊天室的小奇點（Cheer / Bits）贊助留言...';
        } else if (state.ytLive.activePlatform === 'ecpay') {
            titleEl.textContent = state.ytLive.ecpayOnline ? '已連線至綠界實況主贊助通知' : '綠界重新連線中…';
            subEl.textContent = state.ytLive.ecpayOnline ? '正在即時監聽綠界新進贊助留言...' : '斷線期間的贊助不會自動補上';
        } else {
            titleEl.textContent = '已連線至 YT 直播聊天室';
            subEl.textContent = '正在即時監聽 Super Chat 與超級貼圖...';
        }
        btnEl.textContent = '中斷連線'; btnEl.className = 'flex-1 py-2.5 px-3 rounded-xl bg-[#EF4444] hover:bg-[#DC2626] active:translate-y-0.5 text-white font-black text-xs sm:text-sm border-2 border-[#132A46] shadow-[3px_3px_0px_#132A46] transition-all cursor-pointer';
    } else {
        dotEl.className = 'w-2.5 h-2.5 rounded-full bg-slate-400 shrink-0';
        const p = state.ytConfig.platform || 'youtube';
        if (p === 'twitch') {
            titleEl.textContent = '尚未連線 Twitch 直播間';
            subEl.textContent = '輸入 Twitch 頻道網址即可免金鑰即時接收小奇點贊助留言';
        } else if (p === 'ecpay') {
            titleEl.textContent = '尚未連線綠界贊助';
            subEl.textContent = '貼上綠界「贊助成功動畫網址」即可即時接收抖內留言';
        } else {
            titleEl.textContent = '尚未連線 YT 直播間';
            subEl.textContent = '輸入直播網址與 API Key 即可自動抓取 Super Chat 與超級貼圖';
        }
        btnEl.textContent = '開始連線'; btnEl.className = 'flex-1 py-2.5 px-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] active:translate-y-0.5 text-white font-black text-xs sm:text-sm border-2 border-[#132A46] shadow-[3px_3px_0px_#132A46] transition-all cursor-pointer';
    }
}
async function toggleYtLiveConnection() {
    if (state.ytLive.isConnected) { stopYtLivePolling(); showToast('已經斷開直播連線囉'); return; }
    saveYtConfigInputs();
    const platform = state.ytConfig.platform || 'youtube';
    const btnEl = document.getElementById('ytConnectToggleBtn');

    if (platform === 'twitch') {
        const channel = extractTwitchChannel(state.ytConfig.twitchChannel);
        if (!channel) { showToast('請先輸入正確的 Twitch 頻道網址或名稱'); return; }
        btnEl.disabled = true; btnEl.textContent = '連線中...';
        try {
            await connectTwitchLive(channel);
        } catch (err) {
            stopYtLivePolling();
            showToast(err.message || 'Twitch 連線失敗');
        } finally { btnEl.disabled = false; }
        return;
    }

    if (platform === 'ecpay') {
        const donateId = extractEcpayDonateId(state.ytConfig.ecpayUrl);
        if (!donateId) { showToast('請先貼上正確的綠界「贊助成功動畫網址」'); return; }
        btnEl.disabled = true; btnEl.textContent = '連線中...';
        try {
            await connectEcpayDonate(donateId);
        } catch (err) {
            stopYtLivePolling();
            showToast(err.message || '綠界贊助連線失敗');
        } finally { btnEl.disabled = false; }
        return;
    }

    const videoId = extractYoutubeVideoId(state.ytConfig.videoUrlOrId), apiKey = state.ytConfig.apiKey;
    if (!videoId || !apiKey) { showToast('請先輸入正確的 YouTube 直播網址與 API Key'); return; }
    btnEl.disabled = true; btnEl.textContent = '連線中...';
    try {
        const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=liveStreamingDetails&id=${encodeURIComponent(videoId)}&key=${encodeURIComponent(apiKey)}`);
        if (!res.ok) throw new Error('無法讀取直播資訊，請確認網址與 API Key');
        const data = await res.json();
        const liveChatId = data?.items?.[0]?.liveStreamingDetails?.activeLiveChatId;
        if (!liveChatId) throw new Error('找不到進行中的直播聊天室（請確認直播已開始）');
        state.ytLive.isConnected = true;
        state.ytLive.activePlatform = 'youtube';
        state.ytLive.isInitialPoll = true;
        state.ytLive.liveChatId = liveChatId;
        state.ytLive.nextPageToken = null;
        startYtCountdown(); updateYtModalStatusUI(); updateUIControls();
        showToast('成功連線 YT 直播！將自動接收新的 Super Chat 與超級貼圖');
        pollYtLiveChatMessages();
    } catch (err) {
        state.ytLive.isConnected = false; state.ytLive.activePlatform = null; updateYtModalStatusUI(); updateUIControls(); showToast(err.message || '連線失敗');
    } finally { btnEl.disabled = false; }
}

function connectTwitchLive(channel) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
        const timeoutId = setTimeout(() => {
            if (!settled) {
                settled = true;
                try { ws.close(); } catch {}
                reject(new Error('Twitch 聊天室連線逾時，請稍後再試'));
            }
        }, 8000);

        ws.onopen = () => {
            ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
            ws.send('PASS SCHMOOPIIE');
            ws.send(`NICK justinfan${Math.floor(10000 + Math.random() * 89999)}`);
            ws.send(`JOIN #${channel}`);
            if (!settled) {
                settled = true;
                clearTimeout(timeoutId);
                state.ytLive.isConnected = true;
                state.ytLive.activePlatform = 'twitch';
                state.ytLive.twitchWs = ws;
                startYtCountdown(); updateYtModalStatusUI(); updateUIControls();
                showToast(`已連線 Twitch #${channel}！將即時接收小奇點贊助留言`);
                resolve();
            }
        };

        ws.onmessage = (event) => {
            const lines = String(event.data || '').split('\r\n');
            let addedCount = 0;
            lines.forEach((line) => {
                if (!line) return;
                if (line.startsWith('PING')) {
                    try { ws.send('PONG :tmi.twitch.tv'); } catch {}
                    return;
                }
                if (!line.startsWith('@') || !line.includes(' PRIVMSG ')) return;
                const spaceIdx = line.indexOf(' ');
                const tags = parseTwitchIrcTags(line.slice(1, spaceIdx));
                const bits = Number(tags.bits || 0);
                if (!bits || bits <= 0) return;

                const msgId = tags.id ? `tw_${tags.id}` : `tw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
                if (state.ytLive.seenMessageIds[msgId]) return;
                state.ytLive.seenMessageIds[msgId] = true;

                const msgMatch = line.match(/ PRIVMSG #[^ ]+ :(.*)$/);
                const rawMsg = msgMatch ? msgMatch[1].trim() : '';
                const cleanMsg = rawMsg.replace(/\b[a-zA-Z]*cheer\d+\b/gi, '').replace(/\s+/g, ' ').trim() || rawMsg;
                const author = tags['display-name'] || 'Twitch 觀眾';
                const approxTwd = Math.round(bits * 0.33 * 100) / 100;

                const r = enqueueSuperChatEntry({
                    id: msgId,
                    author,
                    amount: `${bits.toLocaleString('en-US')} Bits`,
                    currency: 'TWD',
                    amountValue: approxTwd,
                    message: cleanMsg,
                    sourceLabel: 'Twitch 小奇點',
                    isBits: true,
                    isSticker: false
                });
                if (r.added) addedCount += r.count;
            });
            if (addedCount > 0) {
                saveStateToStorage(); renderChamberCapsules(true); updateUIControls();
                showToast(`收到並裝入 ${addedCount} 顆 Twitch 小奇點扭蛋！`);
            }
        };

        ws.onerror = () => {
            if (!settled) {
                settled = true;
                clearTimeout(timeoutId);
                reject(new Error('無法連線至 Twitch 聊天室'));
            }
        };

        ws.onclose = () => {
            if (state.ytLive.twitchWs === ws && state.ytLive.isConnected) {
                stopYtLivePolling();
                noticeLiveLost('Twitch 聊天室連線中斷，新的贊助不會進來。');
            }
        };
    });
}

const SIGNALR_RS = '\x1e';

async function fetchEcpaySignalrSession(donateId) {
    const res = await fetch('/api/ecpay-donate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ donateId })
    });
    let data = null;
    try { data = await res.json(); } catch {}
    if (!res.ok) {
        if (res.status === 404 || res.status === 405) {
            throw new Error('綠界串接需在正式網站（Cloudflare Pages）使用');
        }
        throw new Error(data?.error || `綠界連線失敗（HTTP ${res.status}）`);
    }
    if (!data?.wsUrl) {
        throw new Error('綠界授權權杖取得失敗，請確認贊助成功動畫網址是否正確');
    }
    return data;
}

let _ecpayBurstQueued = false;
let _ecpayBurstCount = 0;

function scheduleEcpayBurstFlush(addedCount) {
    _ecpayBurstCount += addedCount;
    if (_ecpayBurstQueued) return;
    _ecpayBurstQueued = true;
    // 不能用 requestAnimationFrame：分頁在背景時不會執行，贊助會卡住
    queueMicrotask(() => {
        _ecpayBurstQueued = false;
        const total = _ecpayBurstCount;
        _ecpayBurstCount = 0;
        saveStateToStorage();
        renderChamberCapsules(true);
        updateUIControls();
        if (total > 0) showToast(`收到並裝入 ${total} 顆綠界贊助扭蛋！`);
    });
}

function handleEcpaySignalrInvocation(args) {
    let rawName = '';
    let rawAmount = 0;
    let rawMsg = '';
    if (args.length === 1 && args[0] && typeof args[0] === 'object') {
        rawName = args[0].name ?? args[0].Name ?? '';
        rawAmount = args[0].amount ?? args[0].Amount ?? args[0].TradeAmt ?? 0;
        rawMsg = args[0].msg ?? args[0].Message ?? args[0].message ?? '';
    } else {
        // Official ECPay SignalR signature: connection.on(donateId, (name, amount, msg) => ...)
        rawName = args[0] ?? '';
        rawAmount = args[1] ?? 0;
        rawMsg = args[2] ?? '';
    }

    const author = String(rawName).trim() || '綠界贊助觀眾';
    const amtNum = parseInt(String(rawAmount).replace(/[^\d.-]/g, ''), 10) || 0;
    const msg = String(rawMsg).trim();

    // Short 2-second dedup bucket prevents accidental duplicate WebSocket frames while allowing repeat fans
    const burstBucket = Math.floor(Date.now() / 2000);
    const dedupKey = `ecpay_${burstBucket}_${author}_${amtNum}_${msg.slice(0, 40)}`;
    if (state.ytLive.seenMessageIds[dedupKey]) return;
    state.ytLive.seenMessageIds[dedupKey] = true;

    const r = enqueueSuperChatEntry({
        id: `ecpay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        author,
        amount: amtNum > 0 ? `NT$ ${amtNum.toLocaleString('en-US')}` : '綠界贊助',
        currency: 'TWD',
        amountValue: amtNum,
        message: msg,
        sourceLabel: '綠界贊助',
        isSticker: false
    });
    if (r.added) {
        scheduleEcpayBurstFlush(r.count);
    }
}

function scheduleEcpayReconnect(donateId) {
    if (!state.ytLive.isConnected || state.ytLive.activePlatform !== 'ecpay' || state.ytLive.ecpayId !== donateId) return;
    if (state.ytLive.ecpayReconnectTimer) return;
    const attempt = state.ytLive.ecpayReconnectAttempt || 0;
    state.ytLive.ecpayReconnectAttempt = Math.min(attempt + 1, 6);
    // 第一次立刻重連，縮短漏接贊助的空檔
    const delayMs = attempt === 0 ? 0 : Math.min(30000, 1500 * Math.pow(2, attempt - 1)) + Math.floor(Math.random() * 1500);
    state.ytLive.ecpayReconnectTimer = setTimeout(async () => {
        state.ytLive.ecpayReconnectTimer = null;
        if (!state.ytLive.isConnected || state.ytLive.activePlatform !== 'ecpay' || state.ytLive.ecpayId !== donateId) return;
        try {
            await openEcpaySignalrSocket(donateId, true);
        } catch {
            scheduleEcpayReconnect(donateId);
        }
    }, delayMs);
}

let _ecpayOfflineTimer = null;

function setEcpayOnline(online) {
    state.ytLive.ecpayOnline = online;
    clearTimeout(_ecpayOfflineTimer);
    if (online) setNotice('live', false);
    else {
        _ecpayOfflineTimer = setTimeout(() => setNotice('live', {
            text: '綠界連線中斷，正在自動重連。斷線期間的贊助不會自動補上，請對照綠界後台手動新增。'
        }), 10000);
    }
    updateYtModalStatusUI(); updateUIControls();
}

function dropEcpaySocket(ws, donateId) {
    clearInterval(state.ytLive.ecpayPingTimer);
    state.ytLive.ecpayPingTimer = null;
    state.ytLive.ecpayWs = null;
    try { ws.close(); } catch {}
    setEcpayOnline(false);
    scheduleEcpayReconnect(donateId);
}

async function openEcpaySignalrSocket(donateId, isReconnect = false) {
    const session = await fetchEcpaySignalrSession(donateId);
    // 等待期間使用者可能已按下中斷連線
    if (isReconnect && (!state.ytLive.isConnected || state.ytLive.ecpayId !== donateId)) return;
    const targetName = String(session.donateId || donateId).toLowerCase();

    return new Promise((resolve, reject) => {
        let settled = false;
        let handshaked = false;
        const ws = new WebSocket(session.wsUrl);
        state.ytLive.ecpayWs = ws;

        const timeoutId = setTimeout(() => {
            if (!settled) {
                settled = true;
                try { ws.close(); } catch {}
                reject(new Error('綠界即時推播連線逾時，請稍後再試'));
            }
        }, 10000);

        ws.onopen = () => {
            try {
                ws.send(JSON.stringify({ protocol: 'json', version: 1 }) + SIGNALR_RS);
            } catch {
                if (!settled) {
                    settled = true;
                    clearTimeout(timeoutId);
                    reject(new Error('綠界 SignalR 握手傳送失敗'));
                }
            }
        };

        ws.onmessage = (event) => {
            if (state.ytLive.ecpayWs !== ws) { try { ws.close(); } catch {} return; }
            state.ytLive.ecpayLastFrameAt = Date.now();
            const chunks = String(event.data || '').split(SIGNALR_RS).filter(Boolean);
            for (const chunk of chunks) {
                let frame = null;
                try { frame = JSON.parse(chunk); } catch { continue; }
                if (!frame || typeof frame !== 'object') continue;

                // 1. SignalR handshake acknowledgment ({} or { error })
                if (!handshaked) {
                    handshaked = true;
                    clearTimeout(timeoutId);
                    if (frame.error) {
                        if (!settled) {
                            settled = true;
                            try { ws.close(); } catch {}
                            reject(new Error(`綠界即時推播驗證失敗：${frame.error}`));
                        }
                        return;
                    }
                    state.ytLive.ecpayReconnectAttempt = 0;
                    setEcpayOnline(true);
                    if (state.ytLive.ecpayPingTimer) clearInterval(state.ytLive.ecpayPingTimer);
                    state.ytLive.ecpayPingTimer = setInterval(() => {
                        // 伺服器約每 15 秒會送一次訊號；太久沒收到代表連線已失效，但瀏覽器還沒發現
                        if (Date.now() - state.ytLive.ecpayLastFrameAt > 60000) {
                            dropEcpaySocket(ws, donateId);
                            return;
                        }
                        if (ws.readyState === WebSocket.OPEN) {
                            try { ws.send('{"type":6}' + SIGNALR_RS); } catch {}
                        }
                    }, 15000);

                    if (!isReconnect) {
                        state.ytLive.isConnected = true;
                        state.ytLive.activePlatform = 'ecpay';
                        state.ytLive.ecpayId = donateId;
                        state.ytLive.isInitialPoll = false;
                        startYtCountdown();
                        updateYtModalStatusUI();
                        updateUIControls();
                        showToast('已連線綠界贊助！將即時接收新的抖內留言');
                    }
                    if (!settled) {
                        settled = true;
                        resolve();
                    }
                    continue;
                }

                // 2. Server Ping (type 6) -> reply Ping
                if (frame.type === 6) {
                    if (ws.readyState === WebSocket.OPEN) {
                        try { ws.send('{"type":6}' + SIGNALR_RS); } catch {}
                    }
                    continue;
                }

                // 3. Hub Invocation (type 1) -> live ECPay donation push!
                if (frame.type === 1) {
                    const method = String(frame.target || '').toLowerCase();
                    if (method === targetName || method === donateId.toLowerCase()) {
                        const args = Array.isArray(frame.arguments) ? frame.arguments : [];
                        handleEcpaySignalrInvocation(args);
                    }
                    continue;
                }

                // 4. Server Close (type 7) -> close & let onclose seamlessly fetch fresh 15-min token
                if (frame.type === 7) {
                    try { ws.close(); } catch {}
                }
            }
        };

        ws.onerror = () => {
            if (!settled) {
                settled = true;
                clearTimeout(timeoutId);
                reject(new Error('無法連線至綠界即時推播伺服器，請稍後再試'));
            }
        };

        ws.onclose = () => {
            clearTimeout(timeoutId);
            if (state.ytLive.ecpayPingTimer && state.ytLive.ecpayWs === ws) {
                clearInterval(state.ytLive.ecpayPingTimer);
                state.ytLive.ecpayPingTimer = null;
            }
            if (!settled) {
                settled = true;
                reject(new Error('綠界即時推播連線已關閉，請確認贊助成功動畫網址是否正確'));
                return;
            }
            // Keep long streams connected seamlessly when ECPay's 15-minute JWT expires or host restarts
            if (state.ytLive.isConnected && state.ytLive.activePlatform === 'ecpay' && state.ytLive.ecpayWs === ws) {
                dropEcpaySocket(ws, donateId);
            }
        };
    });
}

async function connectEcpayDonate(donateId) {
    await openEcpaySignalrSocket(donateId, false);
}

function stopYtLivePolling(keepExpiredState = false) {
    clearTimeout(_ecpayOfflineTimer);
    state.ytLive.ecpayOnline = false;
    setNotice('live', false);
    rememberLive(null);
    state.ytLive.isConnected = false; state.ytLive.activePlatform = null; state.ytLive.liveChatId = null; state.ytLive.ecpayId = null; state.ytLive.isInitialPoll = true;
    state.ytLive.ecpayReconnectAttempt = 0;
    if (state.ytLive.twitchWs) {
        const oldWs = state.ytLive.twitchWs;
        state.ytLive.twitchWs = null;
        try { oldWs.close(); } catch {}
    }
    if (state.ytLive.ecpayWs) {
        const oldEcpayWs = state.ytLive.ecpayWs;
        state.ytLive.ecpayWs = null;
        try { oldEcpayWs.close(); } catch {}
    }
    if (state.ytLive.ecpayPingTimer) { clearInterval(state.ytLive.ecpayPingTimer); state.ytLive.ecpayPingTimer = null; }
    if (state.ytLive.ecpayReconnectTimer) { clearTimeout(state.ytLive.ecpayReconnectTimer); state.ytLive.ecpayReconnectTimer = null; }
    if (!keepExpiredState) { state.ytLive.isExpired = false; state.ytLive.endTime = null; }
    if (state.ytLive.pollTimer) { clearTimeout(state.ytLive.pollTimer); state.ytLive.pollTimer = null; }
    if (state.ytLive.countdownTimer) { clearInterval(state.ytLive.countdownTimer); state.ytLive.countdownTimer = null; }
    updateYtModalStatusUI(); updateUIControls();
}
const YT_MAX_POLL_RETRIES = 6;
let _ytPollSession = 0;

async function pollYtLiveChatMessages(session = ++_ytPollSession, failures = 0) {
    const isStale = () => session !== _ytPollSession || !state.ytLive.isConnected || state.ytLive.activePlatform !== 'youtube';
    if (isStale() || !state.ytLive.liveChatId) return;
    try {
        let url = `https://www.googleapis.com/youtube/v3/liveChat/messages?liveChatId=${encodeURIComponent(state.ytLive.liveChatId)}&part=snippet,authorDetails&key=${encodeURIComponent(state.ytConfig.apiKey)}`;
        if (state.ytLive.nextPageToken) url += `&pageToken=${encodeURIComponent(state.ytLive.nextPageToken)}`;
        const res = await fetch(url);
        if (!res.ok) throw Object.assign(new Error('輪詢中斷'), { fatal: res.status < 500 && res.status !== 429 });
        const data = await res.json();
        if (isStale()) return;
        state.ytLive.nextPageToken = data.nextPageToken || state.ytLive.nextPageToken;
        const items = Array.isArray(data.items) ? data.items : [];

        // 首次連線先將既有歷史訊息標記已讀，避免開台前的舊 SC 一次湧入蛋艙
        if (state.ytLive.isInitialPoll) {
            items.forEach((msg) => { if (msg?.id) state.ytLive.seenMessageIds[msg.id] = true; });
            state.ytLive.isInitialPoll = false;
        } else {
            let addedCount = 0;
            items.forEach((msg) => {
                if (!msg?.id || state.ytLive.seenMessageIds[msg.id]) return;
                state.ytLive.seenMessageIds[msg.id] = true;
                const s = msg.snippet || {}, author = msg.authorDetails?.displayName || '熱心觀眾';
                if (s.type === 'superChatEvent' && s.superChatDetails) {
                    const d = s.superChatDetails;
                    const r = enqueueSuperChatEntry({
                        id: msg.id,
                        author,
                        amount: d.amountDisplayString || 'Super Chat',
                        currency: d.currency,
                        amountValue: d.amountMicros ? Number(d.amountMicros) / 1000000 : undefined,
                        message: d.userComment || '',
                        isSticker: false
                    });
                    if (r.added) addedCount += r.count;
                } else if (s.type === 'superStickerEvent' && s.superStickerDetails) {
                    const d = s.superStickerDetails;
                    const stickerAlt = d.superStickerMetadata?.altText ? `【超級貼圖：${d.superStickerMetadata.altText}】` : '【超級貼圖支持】';
                    const r = enqueueSuperChatEntry({
                        id: msg.id,
                        author,
                        amount: d.amountDisplayString || '超級貼圖',
                        currency: d.currency,
                        amountValue: d.amountMicros ? Number(d.amountMicros) / 1000000 : undefined,
                        message: stickerAlt,
                        isSticker: true
                    });
                    if (r.added) addedCount += r.count;
                }
            });
            if (addedCount > 0) {
                saveStateToStorage(); renderChamberCapsules(true); updateUIControls();
                showToast(`收到並裝入 ${addedCount} 顆贊助扭蛋！`);
            }
        }
        state.ytLive.pollTimer = setTimeout(() => pollYtLiveChatMessages(session), Math.max(3500, Number(data.pollingIntervalMillis) || 5000));
    } catch (err) {
        if (isStale()) return;
        // 網路或伺服器短暫異常先自動重試，讀取進度會保留，不會漏掉中間的贊助
        if (!err?.fatal && failures < YT_MAX_POLL_RETRIES) {
            state.ytLive.pollTimer = setTimeout(() => pollYtLiveChatMessages(session, failures + 1), Math.min(30000, 3500 * 2 ** failures));
            return;
        }
        stopYtLivePolling(); noticeLiveLost('YT 直播聊天室連線中斷，新的贊助不會進來。');
    }
}
function parseSuperChatAmountValue(e) { if (typeof e.amountValue === 'number' && !Number.isNaN(e.amountValue)) return e.amountValue; const m = String(e.amount || '').replace(/,/g, '').match(/[\d.]+/); return m ? parseFloat(m[0]) : 0; }
function parseSuperChatCurrency(e) { if (e.currency) return e.currency.trim().toUpperCase(); const r = String(e.amount || ''); if (/NT\$|TWD/i.test(r)) return 'TWD'; if (/HK\$|HKD/i.test(r)) return 'HKD'; if (/US\$|USD|\$/i.test(r)) return 'USD'; if (/JP¥|¥|￥|JPY/i.test(r)) return 'JPY'; return state.ytConfig.currency || 'TWD'; }
// 手動輸入的「$450」視為基準幣別，有寫明幣別才換算；全形數字轉半形
function parseManualYtAmount(text) {
    const amount = text.normalize('NFKC');
    const code = (amount.toUpperCase().match(/[A-Z]{3}/g) || []).find((c) => getRateToTwd(c));
    const hasExplicitCurrency = /NT\$|HK\$|US\$|¥/i.test(amount);
    return {
        currency: code || (hasExplicitCurrency ? parseSuperChatCurrency({ amount }) : (state.ytConfig.currency || 'TWD')),
        amountValue: parseSuperChatAmountValue({ amount }) || 0
    };
}
// manual：主持人手動新增，不受截止時間、最低門檻與幣別限制（至少 1 顆），但倍數加碼規則相同
function enqueueSuperChatEntry(entry, { manual = false } = {}) {
    // 分頁在背景時倒數計時會延遲，所以直接比對截止時間
    const isPastDeadline = state.ytLive.isExpired || (state.ytLive.endTime && Date.now() >= state.ytLive.endTime);
    if (!manual && isPastDeadline) return { added: false, count: 0, reason: 'expired' };
    const baseCurrency = YT_CURRENCY_META[state.ytConfig.currency] ? state.ytConfig.currency : 'TWD';
    const minAmount = sanitizeYtAmountInput(state.ytConfig.minAmount, baseCurrency);
    const entryCurrency = parseSuperChatCurrency(entry), rawVal = parseSuperChatAmountValue(entry);
    let eff = rawVal;
    if (entryCurrency !== baseCurrency) {
        // 小奇點沒有幣別，不受「僅接受相同幣別」限制
        const blocked = state.ytConfig.foreignCurrencyMode === 'sameOnly' && !entry.isBits;
        if (blocked && !manual) return { added: false, count: 0, reason: 'currency', baseCurrency };
        const rate = getRateToTwd(entryCurrency);
        if (!rate && minAmount > 0 && !manual) {
            setNotice('currency', { text: `${entry.author} 的 ${entry.amount}（${entryCurrency}）無法換算匯率，沒有裝入蛋艙，請手動新增。` });
            return { added: false, count: 0, reason: 'currency', baseCurrency };
        }
        eff = blocked || !rate ? 0 : (rawVal * rate) / getRateToTwd(baseCurrency);
    }
    if (!manual && minAmount > 0 && eff + 1e-6 < minAmount) return { added: false, count: 0, reason: 'belowMin', baseCurrency };
    const allowDup = state.ytConfig.allowDuplicateUser === true;
    if (!allowDup && state.ytPool.some((i) => i.author === entry.author)) return { added: false, count: 0, reason: 'duplicate' };
    let ballCount = 1;
    if (allowDup && state.ytConfig.amountMode === 'perThreshold' && minAmount > 0) {
        ballCount = Math.min(Math.max(1, Math.min(50, Math.floor(Number(state.ytConfig.maxBallsPerSc) || 10))), Math.max(1, Math.floor((eff + 1e-6) / minAmount)));
    }
    const baseId = entry.id || `sc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const timeStr = new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' });
    for (let k = 1; k <= ballCount; k++) {
        state.ytPool.push({
            id: ballCount > 1 ? `${baseId}_${k}` : baseId,
            author: entry.author,
            amount: ballCount > 1 ? `${entry.amount} (${k}/${ballCount})` : entry.amount,
            message: entry.message,
            sourceLabel: entry.sourceLabel || (entry.isSticker ? '超級貼圖' : 'Super Chat'),
            isSticker: Boolean(entry.isSticker),
            time: timeStr
        });
    }
    syncItemColors(); return { added: true, count: ballCount };
}
function simulateSuperChat() {
    if (state.ytLive.isExpired) { showToast('限時串接已截止，無法再加入新的 Super Chat'); return; }
    const sample = SAMPLE_SUPER_CHATS[Math.floor(Math.random() * SAMPLE_SUPER_CHATS.length)];
    const suffix = Math.floor(10 + Math.random() * 89), authorName = `${sample.author}#${suffix}`;
    const r = enqueueSuperChatEntry({ id: `sim_${Date.now()}_${suffix}`, author: authorName, amount: sample.amount, currency: 'TWD', message: sample.message });
    if (!r.added) { showToast(r.reason === 'duplicate' ? `${authorName} 已在名單中` : `${authorName} (${sample.amount}) 未達門檻`); return; }
    saveStateToStorage(); renderChamberCapsules(true); updateUIControls();
    showToast(r.count > 1 ? `已裝入 ${authorName} (${sample.amount})，依倍數共 ${r.count} 顆！` : `已裝入 ${authorName} (${sample.amount}) 的 Super Chat！`);
}
function addManualYtEntry(e) {
    e.preventDefault(); const aEl = document.getElementById('ytManualAuthorInput'), amtEl = document.getElementById('ytManualAmountInput'), mEl = document.getElementById('ytManualMessageInput');
    const author = aEl.value.trim(); if (!author) { showToast('請輸入觀眾名稱'); aEl.focus(); return; }
    const amountText = amtEl.value.trim();
    const r = enqueueSuperChatEntry({
        id: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        author,
        amount: amountText || '手動新增',
        ...parseManualYtAmount(amountText),
        message: mEl.value.trim()
    }, { manual: true });
    if (!r.added) { showToast(`「${author}」已在名單中`); return; }
    aEl.value = ''; amtEl.value = ''; mEl.value = ''; aEl.focus();
    saveStateToStorage(); renderChamberCapsules(true); updateUIControls(); renderYtQueuePreview(); showToast(r.count > 1 ? `已手動新增「${author}」，依倍數共 ${r.count} 顆！` : `已手動新增「${author}」`);
}
function removeYtPoolItem(idx) { state.ytPool.splice(idx, 1); saveStateToStorage(); renderChamberCapsules(false); updateUIControls(); renderYtQueuePreview(); }
function clearYtPool() {
    if (state.ytPool.length === 0) return;
    openConfirmModal({ title: '確認清空贊助留言名單', message: `即將清空目前蛋艙中 ${state.ytPool.length} 筆待抽名單！`, confirmText: '確定清空', onConfirm: () => { state.ytPool = []; saveStateToStorage(); renderChamberCapsules(false); updateUIControls(); renderYtQueuePreview(); showToast('已清空待抽贊助名單'); } });
}
function renderYtQueuePreview() {
    const listEl = document.getElementById('ytQueuePreviewList'), countEl = document.getElementById('ytQueueCountLabel');
    countEl.textContent = `${state.ytPool.length} 筆`;
    if (state.ytPool.length === 0) { listEl.innerHTML = `<div class="text-center py-5 text-xs font-bold text-slate-400 bg-[#FAF4EA] rounded-xl border border-dashed border-slate-300">目前蛋艙內尚無贊助留言名單</div>`; return; }
    listEl.innerHTML = state.ytPool.map((sc, idx) => `<div class="flex items-center justify-between gap-2 bg-[#FAF4EA] px-3 py-2 rounded-xl border border-[#132A46]"><div class="min-w-0"><div class="flex items-center gap-1.5"><span class="text-xs font-black text-[#132A46] truncate">${escapeHtml(sc.author)}</span><span class="px-1.5 py-0.5 rounded bg-[#FDE68A] border border-[#132A46]/40 text-[10px] font-black text-[#132A46] shrink-0">${escapeHtml(sc.amount)}</span></div><div class="text-[11px] font-bold text-slate-500 truncate">${escapeHtml(sc.message || '（純贊助支持）')}</div></div><button type="button" onclick="removeYtPoolItem(${idx})" class="w-6 h-6 rounded-lg hover:bg-[#EF4444] text-slate-600 hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer">×</button></div>`).join('');
}

let pendingConfirmCallback = null;
let confirmReturnFocus = null;
function openConfirmModal({ title, message, confirmText = '確定清空', onConfirm }) {
    document.getElementById('confirmModalTitle').textContent = title;
    document.getElementById('confirmModalMessage').textContent = message;
    document.getElementById('confirmModalOkBtn').textContent = confirmText;
    pendingConfirmCallback = typeof onConfirm === 'function' ? onConfirm : null;
    const m = document.getElementById('confirmModal'); m.classList.remove('hidden'); m.classList.add('flex');
    // 鍵盤焦點移到確認框，Enter 才不會按到底下的投票按鈕
    if (!m.contains(document.activeElement)) confirmReturnFocus = document.activeElement;
    m.firstElementChild.focus({ preventScroll: true });
    document.getElementById('voteModal').inert = true;
}
function closeConfirmModal() {
    const m = document.getElementById('confirmModal'); m.classList.add('hidden'); m.classList.remove('flex'); pendingConfirmCallback = null;
    document.getElementById('voteModal').inert = false;
    confirmReturnFocus?.focus({ preventScroll: true });
    confirmReturnFocus = null;
}
function executeConfirmAction() { const cb = pendingConfirmCallback; closeConfirmModal(); if (cb) cb(); }

let toastTimer = null;
function showToast(msg) {
    const toast = document.getElementById('toastMessage');
    document.getElementById('toastText').textContent = msg;
    toast.classList.remove('opacity-0', 'translate-y-2'); toast.classList.add('opacity-100', 'translate-y-0');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast.classList.add('opacity-0', 'translate-y-2'); toast.classList.remove('opacity-100', 'translate-y-0'); }, 2200);
}

const TOTAL_TUTORIAL_STEPS = 4;
let currentTutorialStep = 0;
let isTutorialRequired = false;

function openTutorialModal(stepIndex = 0, forceRequired = false) {
    isTutorialRequired = Boolean(forceRequired);
    currentTutorialStep = Math.max(0, Math.min(TOTAL_TUTORIAL_STEPS - 1, stepIndex));
    const skipBtn = document.getElementById('tutorialSkipBtn');
    if (skipBtn) skipBtn.classList.toggle('hidden', isTutorialRequired);
    renderTutorialStep();
    const m = document.getElementById('tutorialModal'); m.classList.remove('hidden'); m.classList.add('flex');
}

function toggleTutorialInputVisibility(inputId, btnEl) {
    const input = document.getElementById(inputId);
    if (!input) return;
    const willShow = input.type === 'password';
    input.type = willShow ? 'text' : 'password';
    if (btnEl) btnEl.textContent = willShow ? '隱藏' : '顯示';
}

function saveTutorialGeminiKey() {
    const input = document.getElementById('tutGeminiKeyInput');
    const key = (input?.value || '').trim();
    if (!key) { showToast('請先把金鑰貼到格子裡喔'); input?.focus(); return; }
    setGeminiApiKey(key);
    showToast('金鑰已存好！開蛋後就能直接點「延伸內容」');
    renderTutorialStep();
}

function renderTutorialStep() {
    document.getElementById('tutorialStepBadge').textContent = `${currentTutorialStep + 1} / ${TOTAL_TUTORIAL_STEPS}`;
    const bodyEl = document.getElementById('tutorialContentBody');
    const hasGeminiKey = Boolean(getGeminiApiKey());

    if (currentTutorialStep === 0) {
        bodyEl.innerHTML = `
            <div class="inline-flex self-center items-center px-3 py-0.5 rounded-full bg-[#E0F2FE] border border-[#132A46] text-[11px] font-black text-[#132A46]">歡迎來玩扭蛋</div>
            <div class="text-center space-y-1.5">
                <h3 class="text-lg font-black text-[#132A46]">這台扭蛋機有點不一樣</h3>
                <p class="text-xs font-bold text-slate-600 leading-relaxed">除了把選項裝進去轉一轉，它還藏了兩個好玩的功能：開蛋後會幫你生出新點子，直播時也能直接把觀眾放進蛋艙抽獎！</p>
            </div>
            <div class="p-3 rounded-2xl bg-white border-2 border-[#132A46] grid grid-cols-2 gap-2.5">
                <div class="p-3 rounded-xl bg-[#E0F2FE]/80 border-2 border-[#132A46] shadow-[2px_2px_0_#132A46] text-center flex flex-col items-center gap-1.5">
                    <span class="w-8 h-8 rounded-full bg-[#0284C7] border-[1.5px] border-[#132A46] flex items-center justify-center text-white">
                        <svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z"/></svg>
                    </span>
                    <div class="text-xs font-black text-[#132A46]">開蛋找靈感</div>
                    <div class="text-[10.5px] font-bold text-slate-600 leading-snug">接上金鑰就能幫你延伸新話題與新選項</div>
                </div>
                <div class="p-3 rounded-xl bg-[#FDE68A]/85 border-2 border-[#132A46] shadow-[2px_2px_0_#132A46] text-center flex flex-col items-center gap-1.5">
                    <span class="w-8 h-8 rounded-full bg-[#132A46] border-[1.5px] border-[#132A46] flex items-center justify-center text-[#FDE68A]">
                        <svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                    </span>
                    <div class="text-xs font-black text-[#132A46]">直播贊助抽獎</div>
                    <div class="text-[10.5px] font-bold text-slate-600 leading-snug">支援 YT、Twitch、綠界，抽中還能存紀念卡</div>
                </div>
            </div>`;
    } else if (currentTutorialStep === 1) {
        bodyEl.innerHTML = `
            <div class="inline-flex self-center items-center px-3 py-0.5 rounded-full bg-[#E0F2FE] border border-[#132A46] text-[11px] font-black text-[#132A46]">接上 AI 小鑰匙</div>
            <div class="text-center space-y-1.5">
                <h3 class="text-lg font-black text-[#132A46]">三步驟啟用「延伸內容」</h3>
                <p class="text-xs font-bold text-slate-600 leading-relaxed">跟著下面三小步就能打開 AI 靈感功能。鑰匙只會留在你自己的瀏覽器裡，放心貼上就好！</p>
            </div>
            <div class="p-3.5 rounded-2xl bg-white border-2 border-[#132A46] space-y-2.5">
                <div class="space-y-1.5 text-xs font-bold text-[#132A46]">
                    <div class="flex items-center justify-between gap-2">
                        <span>1. 點右邊去免費領一把金鑰</span>
                        <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" class="shrink-0 px-2.5 py-1 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white border-[1.5px] border-[#132A46] text-[11px] font-black transition-colors">前往領取 ↗</a>
                    </div>
                    <div>2. 複製那串 <span class="px-1.5 py-0.5 rounded bg-[#FDE68A] font-mono text-[11px] font-black">AIzaSy...</span> 或 <span class="px-1.5 py-0.5 rounded bg-[#FDE68A] font-mono text-[11px] font-black">AQ....</span> 開頭的文字</div>
                    <div>3. 貼到下方格子，再按「儲存」</div>
                </div>
                <div class="relative flex items-center">
                    <input id="tutGeminiKeyInput" type="password" autocomplete="off" value="${escapeHtml(getGeminiApiKey())}" placeholder="把 AIzaSy... 或 AQ.... 金鑰貼在這裡" onkeydown="if(event.key==='Enter'){event.preventDefault();saveTutorialGeminiKey();}" class="w-full pl-3 pr-14 py-2 rounded-xl bg-white border-2 border-[#132A46] focus:outline-none text-xs font-bold text-[#132A46]">
                    <button type="button" onclick="toggleTutorialInputVisibility('tutGeminiKeyInput', this)" class="absolute right-2 px-2 py-0.5 rounded-md bg-white hover:bg-[#FAF4EA] border border-[#132A46]/40 text-[10px] font-black text-[#132A46] cursor-pointer">顯示</button>
                </div>
                <div class="flex items-center justify-between gap-2 pt-0.5">
                    <span class="text-[11px] font-bold ${hasGeminiKey ? 'text-[#047857]' : 'text-slate-500'}">${hasGeminiKey ? '✓ 已經存好金鑰囉！' : '還沒貼也沒關係，之後再補就好'}</span>
                    <button type="button" onclick="saveTutorialGeminiKey()" class="shrink-0 px-3.5 py-1 rounded-lg bg-[#FDE68A] hover:bg-[#FCD34D] text-[#132A46] border-2 border-[#132A46] text-xs font-black transition-colors cursor-pointer">儲存</button>
                </div>
            </div>`;
    } else if (currentTutorialStep === 2) {
        bodyEl.innerHTML = `
            <div class="inline-flex self-center items-center px-3 py-0.5 rounded-full bg-[#E0F2FE] border border-[#132A46] text-[11px] font-black text-[#132A46]">直播間一起玩</div>
            <div class="text-center space-y-1.5">
                <h3 class="text-lg font-black text-[#132A46]">把直播贊助裝進蛋艙</h3>
                <p class="text-xs font-bold text-slate-600 leading-relaxed">點一下扭蛋機下半部左側的白色銘牌，就能在「自訂模式」與「直播贊助」之間切換。支援 YouTube、Twitch 與綠界贊助！</p>
            </div>
            <div class="p-3.5 rounded-2xl bg-white border-2 border-[#132A46] space-y-2.5 text-center">
                <div class="p-2.5 rounded-xl bg-white border-2 border-[#132A46] flex items-center justify-between gap-2">
                    <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border-2 border-[#0EA5E9] shadow-[0_0_0_2px_rgba(253,230,138,0.85)] text-xs font-black text-[#132A46]">
                        <span class="w-1.5 h-1.5 rounded-full bg-[#E2B87E]"></span>
                        <span>自訂模式</span>
                        <span class="text-slate-400 text-[10px]">⇅</span>
                    </span>
                    <span class="w-1.5 h-4 rounded-full bg-slate-500"></span>
                    <span class="px-3 py-1 rounded-full bg-[#0284C7] text-white text-xs font-black">+ 填裝</span>
                </div>
                <div class="text-[11px] font-black text-[#0284C7]">↑ 點左邊這塊銘牌，即可切換「自訂模式 / 直播贊助」</div>
            </div>
            <p class="rounded-lg bg-[#FDE68A]/55 px-2.5 py-2 text-xs font-bold text-[#132A46]">要用 OBS 直播嗎？點上方的「OBS」複製擷取網址，貼到 OBS 就好。扭蛋機照常在這個瀏覽器操作，畫面會自動同步。</p>`;
    } else {
        bodyEl.innerHTML = `
            <div class="inline-flex self-center items-center px-3 py-0.5 rounded-full bg-[#E0F2FE] border border-[#132A46] text-[11px] font-black text-[#132A46]">準備開轉</div>
            <div class="text-center space-y-1.5">
                <h3 class="text-lg font-black text-[#132A46]">轉動把手，開一顆試試！</h3>
                <p class="text-xs font-bold text-slate-600 leading-relaxed">點機台上面的看板可以改標題，轉動把手或按空白鍵就能出蛋。右上角隨時能重看說明、改金鑰，也能切換機型與配色。</p>
            </div>
            <div class="p-3.5 rounded-2xl bg-white border-2 border-[#132A46] flex flex-col items-center gap-2.5 text-center">
                <div class="inline-flex items-center gap-2 bg-[#132A46] px-3.5 py-2 rounded-xl">
                    <span class="px-2 py-0.5 rounded-full bg-white/15 text-white text-[10px] font-black inline-flex items-center gap-1"><span class="w-3.5 h-3.5 rounded-full bg-[#FDE68A] text-[#132A46] flex items-center justify-center text-[9px] font-black leading-none">?</span><span>導覽</span></span>
                    <span class="px-2.5 py-0.5 rounded-full bg-[#FDE68A] text-[#132A46] text-[11px] font-black">經典 / 復古</span>
                    <span class="flex items-center gap-1.5 bg-white/15 px-2 py-1 rounded-full">
                        <span class="w-3 h-3 rounded-full bg-white"></span>
                        <span class="w-3 h-3 rounded-full bg-[#FDE68A]"></span>
                        <span class="w-3 h-3 rounded-full bg-[#0284C7]"></span>
                    </span>
                </div>
                <span class="text-[11px] font-bold text-slate-500">點頂部看板可改標題 ・ 按 Space 快速轉蛋</span>
            </div>`;
    }

    document.getElementById('tutorialDots').innerHTML = Array.from({ length: TOTAL_TUTORIAL_STEPS }).map((_, idx) => {
        const canJump = !isTutorialRequired || idx <= currentTutorialStep;
        return `<button type="button" ${canJump ? `onclick="goToTutorialStep(${idx})"` : 'disabled'} aria-label="第 ${idx + 1} 步" class="h-2 rounded-full transition-all ${idx === currentTutorialStep ? 'w-6 bg-[#0284C7]' : (canJump ? 'w-2 bg-slate-300 hover:bg-slate-400 cursor-pointer' : 'w-2 bg-slate-200 cursor-not-allowed')}"></button>`;
    }).join('');
    const prevBtn = document.getElementById('tutorialPrevBtn');
    prevBtn.disabled = currentTutorialStep === 0; prevBtn.classList.toggle('opacity-40', currentTutorialStep === 0); prevBtn.classList.toggle('cursor-not-allowed', currentTutorialStep === 0);
    document.getElementById('tutorialNextBtn').textContent = currentTutorialStep === TOTAL_TUTORIAL_STEPS - 1 ? '開始使用' : '下一步';
}
function goToTutorialStep(idx) {
    if (isTutorialRequired && idx > currentTutorialStep) return;
    currentTutorialStep = Math.max(0, Math.min(TOTAL_TUTORIAL_STEPS - 1, idx));
    renderTutorialStep();
}
function prevTutorialStep() { if (currentTutorialStep > 0) { currentTutorialStep--; renderTutorialStep(); } }
function nextTutorialStep() { if (currentTutorialStep < TOTAL_TUTORIAL_STEPS - 1) { currentTutorialStep++; renderTutorialStep(); } else finishTutorial(); }
function finishTutorial() {
    isTutorialRequired = false;
    const m = document.getElementById('tutorialModal'); m.classList.add('hidden'); m.classList.remove('flex');
    try { localStorage.setItem('gacha_tutorial_seen_v2', '1'); localStorage.setItem('gacha_tutorial_seen_v1', '1'); } catch {}
}

function escapeHtml(text) { const d = document.createElement('div'); d.textContent = text; return d.innerHTML; }

if (!isObsView) document.addEventListener('keydown', (e) => {
    const introOpen = !document.getElementById('introOverlay')?.classList.contains('hidden');
    if (introOpen) {
        if (e.key === 'Escape' || e.code === 'Space' || e.key === 'Enter') {
            e.preventDefault();
            dismissIntro();
        }
        return;
    }

    const companyOpen = !document.getElementById('companyModal').classList.contains('hidden');
    const obsOpen = !document.getElementById('obsModal').classList.contains('hidden');
    const tutorialOpen = !document.getElementById('tutorialModal').classList.contains('hidden');
    const screenshotOpen = !document.getElementById('screenshotPreviewModal').classList.contains('hidden');
    const confirmOpen = !document.getElementById('confirmModal').classList.contains('hidden');
    const marqueeOpen = !document.getElementById('marqueeModal').classList.contains('hidden');
    const settingsOpen = !document.getElementById('settingsModal').classList.contains('hidden');
    const historyOpen = !document.getElementById('historyModal').classList.contains('hidden');
    const ytConfigOpen = !document.getElementById('ytConfigModal').classList.contains('hidden');
    const ytPoolOpen = !document.getElementById('ytPoolModal').classList.contains('hidden');
    const revealOpen = !document.getElementById('revealModal').classList.contains('hidden');
    const voteOpen = state.vote.isOpen;

    if (e.key === 'Escape') {
        if (obsOpen) { closeObsModal(); return; }
        if (companyOpen) { closeCompanyModal(); return; }
        if (tutorialOpen) { if (!isTutorialRequired) finishTutorial(); return; }
        if (screenshotOpen) { closeScreenshotPreviewModal(); return; }
        if (confirmOpen) { closeConfirmModal(); return; }
        if (marqueeOpen) { closeMarqueeModal(); return; }
        if (settingsOpen) { closeSettingsModal(); return; }
        if (historyOpen) { closeHistoryModal(); return; }
        if (ytConfigOpen) { closeYtConfigModal(); return; }
        if (ytPoolOpen) { closeYtPoolModal(); return; }
        if (voteOpen) { requestCloseVoteModal(); return; }
        if (revealOpen) closeRevealModal();
        return;
    }
    if (obsOpen || companyOpen || tutorialOpen || screenshotOpen || confirmOpen || marqueeOpen || settingsOpen || historyOpen || ytConfigOpen || ytPoolOpen || voteOpen) return;
    if (e.code === 'Space' || e.key === 'Enter') {
        const activeEl = document.activeElement;
        const tag = activeEl?.tagName;
        if (activeEl?.id === 'obsSettingsBtn') return;
        if (activeEl?.matches('#revealModal button:focus-visible')) return;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        e.preventDefault();
        if (e.repeat) return;
        if (revealOpen) { if (!state.isCapsuleOpened) crackOpenCapsule(); else closeRevealModal(); }
        else handleMainAction();
    }
});

// Expose functions globally for inline HTML handlers
if (!isObsView) Object.assign(window, {
    dismissIntro,
    unmuteIntroIfNeeded,
    openCompanyModal,
    closeCompanyModal,
    copyCompanyEmail,
    openObsModal,
    closeObsModal,
    copyObsUrl,
    openObsCaptureWindow,
    runNoticeAction,
    dismissNotice,
    toggleSound,
    openTutorialModal,
    goToTutorialStep,
    prevTutorialStep,
    nextTutorialStep,
    finishTutorial,
    toggleTutorialInputVisibility,
    saveTutorialGeminiKey,
    setMachineStyle,
    setTheme,
    openMarqueeModal,
    closeMarqueeModal,
    saveAndCloseMarqueeModal,
    setActiveMarqueeField,
    insertMarqueeEmoji,
    updateMarqueePreview,
    toggleAppMode,
    handleMachineFillClick,
    openSettingsModal,
    closeSettingsModal,
    saveAndCloseSettings,
    addSingleItem,
    deleteItem,
    toggleBulkEdit,
    applyPreset,
    quickToggleAutoRefill,
    toggleAutoRefillMode,
    resetAllPool,
    clearAllCustomPool,
    spinGachapon,
    openDroppedCapsule,
    crackOpenCapsule,
    closeRevealModal,
    handleRevealSecondaryAction,
    putBackAndRespin,
    openVoteModal,
    requestCloseVoteModal,
    handleVoteMainAction,
    setVoteLive,
    setVotePlatform,
    setVoteDuration,
    saveVoteInputs,
    resetVotes,
    voteByClick,
    addVoteOption,
    removeVoteOption,
    clearVoteOptions,
    toggleVoteBulkEdit,
    saveGeminiKeyAndExtend,
    openGeminiKeySetup,
    toggleGeminiApiKeyVisibility,
    openGoogleAiModeExtend,
    addExtendedIdeaToPool,
    openHistoryModal,
    closeHistoryModal,
    setHistorySort,
    clearHistoryRecords,
    simulateSuperChat,
    openYtConfigModal,
    closeYtConfigModal,
    setLivePlatform,
    toggleYtApiKeyVisibility,
    toggleEcpayUrlVisibility,
    handleYtCurrencyChange,
    handleYtAmountFieldInput,
    setYtMinAmountPreset,
    handleYtAllowDuplicateChange,
    simulateYtCountdownTest,
    setYtDurationPreset,
    saveYtConfigInputs,
    toggleYtLiveConnection,
    openYtPoolModal,
    closeYtPoolModal,
    addManualYtEntry,
    removeYtPoolItem,
    clearYtPool,
    renderYtQueuePreview,
    closeConfirmModal,
    executeConfirmAction,
    closeScreenshotPreviewModal,
    downloadCurrentScreenshot
});

function initApp() {
    if (isObsView) {
        // 還沒連到操作頁前保持空機台，不顯示這個瀏覽器以前存的舊資料
        state.allItems = [];
        state.availablePool = [];
    } else {
        loadSavedState();
    }
    applyMachineAppearance();
    renderMarqueeBoard();
    renderChamberCapsules(false);
    updateUIControls();
    if (isObsView) {
        initObsView();
        return;
    }
    initObsOp();
    syncObs();
    remindLiveAfterReload();
    if (!state.soundEnabled) {
        document.querySelectorAll('.sound-toggle-btn').forEach((btn) => {
            btn.querySelector('.sound-on-icon').classList.add('hidden');
            btn.querySelector('.sound-off-icon').classList.remove('hidden');
        });
    }
    initIntroVideo();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
} else {
    initApp();
}
