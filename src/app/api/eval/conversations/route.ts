import { z } from "zod";
import { identifier } from "../../../../server/tms/client";
import { begin } from "../../../../server/agent/service";
import { endpoint } from "../../../../server/agent/http";
export async function POST(req: Request) {
  return endpoint(
    req,
    z.object({
      awb: identifier,
      tms_api_key: z.string().regex(/^[\x21-\x7e]{1,512}$/),
    }),
    (v) => begin(v.tms_api_key, v.awb),
  );
}
