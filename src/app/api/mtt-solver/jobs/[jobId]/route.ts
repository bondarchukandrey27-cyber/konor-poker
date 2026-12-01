import { NextRequest, NextResponse } from "next/server";
import { requireTelegramSolverUser } from "@/lib/solverRouteAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ jobId: string }> },
) {
  const unauthorized = requireTelegramSolverUser(_request);
  if (unauthorized) return unauthorized;
  const { jobId } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) {
    return NextResponse.json({ error: "Invalid solver job id" }, { status: 400 });
  }

  const baseUrl = process.env.MTT_SOLVER_SERVICE_URL ?? "http://127.0.0.1:8787";
  const token = process.env.MTT_SOLVER_SERVICE_TOKEN;
  try {
    const upstream = await fetch(`${baseUrl.replace(/\/$/, "")}/jobs/${jobId}`, {
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        "x-telegram-init-data": _request.headers.get("x-telegram-init-data") ?? "",
      },
      cache: "no-store",
    });
    return new NextResponse(await upstream.text(), {
      status: upstream.status,
      headers: { "content-type": "application/json" },
    });
  } catch {
    return NextResponse.json(
      { error: "MTT solver service is unavailable. Start the Rust service and try again." },
      { status: 503 },
    );
  }
}
