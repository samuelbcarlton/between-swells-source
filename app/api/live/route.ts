import { connection } from "next/server";
import { allowLive, getLiveForecast } from "@/lib/live/server";

export const maxDuration = 60;
const headers = { "Cache-Control": "private, no-store" };

export async function GET() {
  if (!allowLive) return new Response(null, { status: 403, headers });
  await connection();
  const snapshot = await getLiveForecast();
  return Response.json(snapshot, { headers });
}

// The framework otherwise delegates HEAD to GET, including provider refreshes.
export function HEAD() {
  return new Response(null, { status: allowLive ? 200 : 403, headers });
}
