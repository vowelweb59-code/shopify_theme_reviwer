import { handle, readBody } from "@/lib/service/api/http";
import { setDoNotApproach } from "@/lib/service/api/clients-approach";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Ctx) {
  const { id } = await params;
  return handle(async () => setDoNotApproach(id, await readBody(request)));
}
