// Cloudflare Pages Function: /api/extend
// Calls Google AI Studio Gemini API (gemini-3.5-flash-lite) for both AQ. and AIzaSy... keys.
// Automatically retries transient 5xx (e.g. 503 high demand) responses. Never stores or logs the user's API key.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function requestModel(model, apiKey, payload) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const maxAttempts = 3;
    let upstream = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        upstream = await fetch(endpoint, {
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

        if (upstream.status !== 500 && upstream.status !== 502 && upstream.status !== 503 && upstream.status !== 504) {
            return upstream;
        }
        if (attempt < maxAttempts - 1) {
            await sleep(700 * (attempt + 1));
        }
    }
    return upstream;
}

// Isolate-level model memoization: remembers the first working Gemini endpoint so subsequent
// requests never waste a 404 upstream round-trip before falling back.
const MODEL_CANDIDATES = ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-3.5-flash-lite'];
let preferredModelIdx = 0;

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

        let upstream = await requestModel(MODEL_CANDIDATES[preferredModelIdx], apiKey, payload);
        if (upstream.status === 404) {
            for (let i = 0; i < MODEL_CANDIDATES.length; i++) {
                if (i === preferredModelIdx) continue;
                const candidateRes = await requestModel(MODEL_CANDIDATES[i], apiKey, payload);
                upstream = candidateRes;
                if (candidateRes.status !== 404) {
                    preferredModelIdx = i;
                    break;
                }
            }
        }

        const text = await upstream.text();
        return new Response(text, {
            // Google answers 400 (not 401) for a bad key; the page shows its "check your key" hint on 401
            status: upstream.status === 400 && text.includes('API_KEY_INVALID') ? 401 : upstream.status,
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
