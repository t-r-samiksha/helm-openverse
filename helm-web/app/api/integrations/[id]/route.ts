import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/db";


// DELETE /api/integrations/[id]
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { error } = await supabase
      .from("integration_configs")
      .delete()
      .eq("id", (await params).id);

    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
