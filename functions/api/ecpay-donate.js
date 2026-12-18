// Cloudflare Pages Function: /api/ecpay-donate
// Server-side proxy for ECPay Broadcaster CheckDonate polling to avoid browser CORS blocks.
// Never stores or logs the streamer's Donate ID.

function normalizeDonations(raw) {
    let list = [];
    if (Array.isArray(raw)) {
        list = raw;
    } else if (raw && Array.isArray(raw.lstDonate)) {
        list = raw.lstDonate;
    } else if (raw && Array.isArray(raw.data)) {
        list = raw.data;
    } else if (raw && Array.isArray(raw.donations)) {
        list = raw.donations;
    }
    return list
        .filter((item) => item && typeof item === 'object')
        .map((item) => ({
            id: String(item.donateid ?? item.DonateID ?? item.id ?? item.TradeNo ?? `${item.name || ''}_${item.amount || ''}_${item.msg || ''}`),
            name: String(item.name ?? item.Name ?? '綠界贊助觀眾').trim() || '綠界贊助觀眾',
            amount: Number(item.amount ?? item.Amount ?? item.TradeAmt ?? 0) || 0,
            msg: String(item.msg ?? item.Message ?? item.message ?? '').trim()
        }));
}

export async function onRequestPost(context) {
    try {
        const body = await context.request.json();
        const donateId = typeof body?.donateId === 'string' ? body.donateId.trim() : '';

        // Strict alphanumeric validation to prevent SSRF
        if (!/^[A-Za-z0-9_-]{6,64}$/.test(donateId)) {
            return new Response(JSON.stringify({ error: '綠界贊助 ID 格式不正確，請貼上完整的贊助通知網址或收款 ID' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const targetUrl = `https://payment.ecpay.com.tw/Broadcaster/CheckDonate/${encodeURIComponent(donateId)}`;
        const commonHeaders = {
            'Accept': 'application/json, text/plain, */*',
            'Referer': `https://payment.ecpay.com.tw/Broadcaster/AlertBox/${encodeURIComponent(donateId)}`,
            'Origin': 'https://payment.ecpay.com.tw',
            'User-Agent': 'Mozilla/5.0 (compatible; LuckyGacha/1.0)'
        };

        // ECPay AlertBox polls CheckDonate via POST (empty JSON/form); fallback to GET if POST returns 405
        let upstream = await fetch(targetUrl, {
            method: 'POST',
            headers: { ...commonHeaders, 'Content-Type': 'application/json' },
            body: '{}'
        });

        if (upstream.status === 405 || upstream.status === 400) {
            upstream = await fetch(targetUrl, {
                method: 'GET',
                headers: commonHeaders
            });
        }

        const rawText = await upstream.text();
        if (!upstream.ok) {
            return new Response(JSON.stringify({
                error: `綠界伺服器回應 HTTP ${upstream.status}，請確認贊助通知網址是否正確`
            }), {
                status: upstream.status,
                headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
            });
        }

        let parsed = null;
        try {
            parsed = rawText ? JSON.parse(rawText) : [];
        } catch {
            // Some invalid IDs return an HTML error page instead of JSON
            return new Response(JSON.stringify({
                error: '無法解析綠界回傳資料，請確認貼上的是「贊助通知網址（AlertBox）」而非付款連結'
            }), {
                status: 422,
                headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
            });
        }

        const donations = normalizeDonations(parsed);
        return new Response(JSON.stringify({ ok: true, donations }), {
            status: 200,
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store'
            }
        });
    } catch (err) {
        return new Response(JSON.stringify({ error: '無法連線至綠界伺服器，請稍後再試' }), {
            status: 502,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}
