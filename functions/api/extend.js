// Cloudflare Pages Function: /api/extend
// Supports BOTH Google AI Studio keys (AIzaSy...) and Vertex AI Express Mode keys (AQ....)
// Never stores or logs the user's API key; simply forwards the request server-to-server to avoid browser CORS blocks.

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

        const isVertexExpress = apiKey.startsWith('AQ.');
        const endpoint = isVertexExpress
            ? `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`
            : `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;

        // First try with payload as-is (with google_search tool)
        let upstream = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        // If 400 (e.g. search grounding + JSON schema conflict on some accounts), retry without tools
        if (upstream.status === 400 && payload.tools) {
            const fallbackPayload = { ...payload };
            delete fallbackPayload.tools;
            upstream = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(fallbackPayload)
            });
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
