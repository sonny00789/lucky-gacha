// Cloudflare Pages Function: /api/extend
// Calls Google AI Studio Gemini API (gemini-3.5-flash-lite) for both AQ. and AIzaSy... keys.
// Never stores or logs the user's API key.

async function requestModel(model, apiKey, payload) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    let upstream = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });

    // If 400 (e.g. google_search + JSON schema conflict), retry once without tools
    if (upstream.status === 400 && payload.tools) {
        const fallbackPayload = { ...payload };
        delete fallbackPayload.tools;
        upstream = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(fallbackPayload)
        });
    }
    return upstream;
}

export async function onRequestPost(context) {
    try {
        const body = await context.request.json();
        const apiKey = typeof body?.apiKey === 'string' ? body.apiKey.trim() : '';
        const payload = body?.payload;

        if (!apiKey || !payload) {
            return new Response(JSON.stringify({ error: 'Missing apiKey or payload' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        let upstream = await requestModel('gemini-3.5-flash-lite', apiKey, payload);
        if (upstream.status === 404) {
            upstream = await requestModel('gemini-2.5-flash', apiKey, payload);
        }

        const text = await upstream.text();
        return new Response(text, {
            status: upstream.status,
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store'
            }
        });
    } catch (err) {
        return new Response(JSON.stringify({ error: 'Proxy request failed' }), {
            status: 502,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}
