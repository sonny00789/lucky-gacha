// Cloudflare Pages Function: /api/ecpay-donate
// Server-side token broker for ECPay Broadcaster AlertBox SignalR real-time push.
// ECPay retired the legacy /Broadcaster/CheckDonate/{id} polling endpoint (HTTP 500)
// and migrated AlertBox to SignalR (wss://signalr.ecpay.com.tw/donateHub) using a
// 15-minute JWT issued by /Broadcaster/AlertBoxToken/{id}.
// Never stores or logs the streamer's Donate ID or JWT token.

const BROWSER_UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Lets the stream mascot page (opened from file:// in OBS, so its origin is "null") read the answer.
// No cookies are involved, and callers must already hold the Donate ID.
const RESPONSE_HEADERS = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*'
};

export async function onRequestPost(context) {
    try {
        const body = await context.request.json();
        const donateId = typeof body?.donateId === 'string' ? body.donateId.trim() : '';

        // Strict alphanumeric validation to prevent SSRF
        if (!/^[A-Za-z0-9_-]{6,64}$/.test(donateId)) {
            return new Response(
                JSON.stringify({ error: '網址格式不正確，請貼上綠界後台的完整「贊助成功動畫網址」' }),
                {
                    status: 400,
                    headers: RESPONSE_HEADERS
                }
            );
        }

        const encodedId = encodeURIComponent(donateId);
        const alertBoxUrl = `https://payment.ecpay.com.tw/Broadcaster/AlertBox/${encodedId}`;
        const tokenUrl = `https://payment.ecpay.com.tw/Broadcaster/AlertBoxToken/${encodedId}`;
        const commonHeaders = {
            'Accept': 'application/json, text/plain, */*',
            'Referer': alertBoxUrl,
            'Origin': 'https://payment.ecpay.com.tw',
            'User-Agent': BROWSER_UA
        };

        let token = '';
        let upstreamStatus = 0;

        // 1. Primary path: request fresh 15-minute SignalR JWT directly from ECPay AlertBoxToken
        const tokenRes = await fetch(tokenUrl, {
            method: 'POST',
            headers: commonHeaders
        });
        upstreamStatus = tokenRes.status;

        if (tokenRes.ok) {
            const raw = await tokenRes.text();
            try {
                const parsed = raw ? JSON.parse(raw) : null;
                if (parsed && typeof parsed.token === 'string' && parsed.token.length > 20) {
                    token = parsed.token.trim();
                }
            } catch {
                // Fall through to HTML fallback
            }
        }

        // 2. Fallback path: extract embedded alertBoxToken from the AlertBox HTML page
        if (!token) {
            const pageRes = await fetch(alertBoxUrl, {
                method: 'GET',
                headers: {
                    'Accept': 'text/html,application/xhtml+xml,*/*',
                    'User-Agent': BROWSER_UA
                }
            });
            if (pageRes.ok) {
                const html = await pageRes.text();
                const match = html.match(/alertBoxToken\s*=\s*\{\s*value\s*:\s*["']([^"']+)["']/);
                if (match && match[1] && match[1].length > 20) {
                    token = match[1].trim();
                }
            } else if (!upstreamStatus) {
                upstreamStatus = pageRes.status;
            }
        }

        if (!token) {
            return new Response(
                JSON.stringify({
                    error: '找不到此綠界實況主設定，請確認貼上的是綠界後台的「贊助成功動畫網址」且實況主收款功能已啟用',
                    upstreamStatus
                }),
                {
                    status: 422,
                    headers: RESPONSE_HEADERS
                }
            );
        }

        const wsUrl = `wss://signalr.ecpay.com.tw/donateHub?access_token=${encodeURIComponent(token)}`;
        return new Response(
            JSON.stringify({
                ok: true,
                mode: 'signalr',
                donateId,
                wsUrl
            }),
            {
                status: 200,
                headers: RESPONSE_HEADERS
            }
        );
    } catch {
        return new Response(JSON.stringify({ error: '無法連線至綠界伺服器，請稍後再試' }), {
            status: 502,
            headers: RESPONSE_HEADERS
        });
    }
}
