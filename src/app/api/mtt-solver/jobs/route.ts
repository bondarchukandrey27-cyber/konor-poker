import { NextRequest, NextResponse } from "next/server";
import { requireTelegramSolverUser } from "@/lib/solverRouteAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const unauthorized = requireTelegramSolverUser(request);
  if (unauthorized) return unauthorized;
  const baseUrl = process.env.MTT_SOLVER_SERVICE_URL ?? "http://127.0.0.1:8787";
  const token = process.env.MTT_SOLVER_SERVICE_TOKEN;

  try {
    const upstream = await fetch(`${baseUrl.replace(/\/$/, "")}/jobs`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-telegram-init-data": request.headers.get("x-telegram-init-data") ?? "",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: await request.text(),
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
