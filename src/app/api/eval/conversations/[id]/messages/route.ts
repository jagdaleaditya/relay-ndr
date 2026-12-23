import { z } from "zod";
import { turn } from "../../../../../../server/agent/service";
import { endpoint } from "../../../../../../server/agent/http";
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return endpoint(
    req,
    z.object({ text: z.string().trim().min(1).max(1500) }),
    async (v) => (z.uuid().safeParse(id).success ? turn(id, v.text) : null),
  );
}
