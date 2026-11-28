const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const apiBase = "https://api2.nicehash.com";

function hex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sign(secret: string, payload: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)));
}

async function nicehashGet(path: string) {
  const organizationId = Deno.env.get("NICEHASH_ORGANIZATION_ID");
  const apiKey = Deno.env.get("NICEHASH_API_KEY");
  const apiSecret = Deno.env.get("NICEHASH_API_SECRET");
  if (!organizationId || !apiKey || !apiSecret) throw new Error("NiceHash secrets are not configured");
  const time = Date.now().toString();
  const nonce = crypto.randomUUID();
  const requestId = crypto.randomUUID();
  const message = [time, nonce, organizationId, apiKey, path, "", ""].join("\0");
  const digest = await sign(apiSecret, message);
  const response = await fetch(`${apiBase}${path}`, { method: "GET", headers: { "X-Time": time, "X-Nonce": nonce, "X-Organization-Id": organizationId, "X-Request-Id": requestId, "X-Auth": `${apiKey}:${digest}`, "Accept": "application/json" } });
  const data = await response.json();
  if (!response.ok) throw new Error(`NiceHash API ${response.status}: ${JSON.stringify(data)}`);
  return data;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const [account, rigs] = await Promise.all([nicehashGet("/main/api/v2/accounting/accounts2"), nicehashGet("/main/api/v2/mining/rigs2")]);
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRole) throw new Error("Supabase service configuration is missing");
    const insert = await fetch(`${supabaseUrl}/rest/v1/nicehash_seller_snapshots`, { method: "POST", headers: { "apikey": serviceRole, "Authorization": `Bearer ${serviceRole}`, "Content-Type": "application/json", "Prefer": "return=minimal" }, body: JSON.stringify({ account_data: account, rigs_data: rigs }) });
    if (!insert.ok) throw new Error(`Snapshot storage failed: ${await insert.text()}`);
    return new Response(JSON.stringify({ ok: true, capturedAt: new Date().toISOString(), account, rigs }), { headers: { ...cors, "Content-Type": "application/json" } });
  } catch (error) {
    return new Response(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : "Unknown error" }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});
