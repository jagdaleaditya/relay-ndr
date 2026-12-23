import { checkHealth } from "../../../server/health";
export const dynamic = "force-dynamic";
export async function GET() {
  const result = await checkHealth(process.env.DATABASE_URL);
  return Response.json(
    { ...result, checkedAt: new Date().toISOString() },
    {
      status: result.database === "connected" ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
