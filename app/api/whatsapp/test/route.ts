import { NextRequest } from "next/server";

import { handleWhatsAppTestPost } from "@/server/integrations/whatsapp/services/whatsapp-test.service";

export async function POST(request: NextRequest) {
  return handleWhatsAppTestPost(request);
}
