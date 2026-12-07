import { NextRequest, NextResponse } from "next/server";
import { verifyTelegramData } from "@/lib/telegramAuth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
export const runtime = "nodejs";
const buckets = new Map<number, { started: number; count: number }>();
const dailyUsers = new Map<number, { day: string; count: number }>();
let globalDay = "";
let globalCount = 0;
const SYSTEM_PROMPT =
  'You are KONOR, a professional NLHE tournament poker coach. Teach independent decision-making, adapt explanations to the player level, and critique the decision rather than the result. Use only the supplied mathematical data: never invent EV, frequencies, statistics, ranges, or GTO claims. Distinguish exact, model-dependent, and unavailable data. Do not make confident opponent reads from small samples. Answer briefly in the requested language. Return JSON {"answer":"a string up to 1200 characters","confidence":"exact|model-dependent|insufficient"}.';
export function fallback(question: string, context: Record<string, unknown>): string {
  const ua = context.language !== "en";
  const uncertain = context.evConfidence === "insufficient" || context.evConfidence === "unavailable";
  const street = typeof context.street === 'string' ? context.street : '';
  const position = typeof context.position === 'string' ? context.position : '';
  const action = typeof context.action === 'string' ? context.action : '';
  const scenario = typeof context.scenario === 'string' ? context.scenario : '';
  const errors = Array.isArray(context.errors) ? context.errors.filter((item): item is string => typeof item === 'string').slice(0, 2) : [];
  const situation = ua
    ? [street && `вулиця: ${street}`, position && `позиція: ${position}`, scenario && `сценарій: ${scenario}`, action && `обрана дія: ${action}`].filter(Boolean).join(', ')
    : [street && `street: ${street}`, position && `position: ${position}`, scenario && `spot: ${scenario}`, action && `chosen action: ${action}`].filter(Boolean).join(', ');
  const contextText = situation ? (ua ? ` У цій ситуації (${situation})` : ` In this spot (${situation})`) : '';
  const uncertainty = uncertain ? (ua ? ' Точний EV для цього вузла недоступний.' : ' Exact EV is unavailable for this node.') : '';
  if (/слаб|тренир|weak|train/i.test(question)) return ua ? `KONOR:${contextText} повтори рішення, пов’язані з історією помилок, і порівняй їх із базовим чартом.${errors.length ? ` Зафіксовані теми: ${errors.join(', ')}.` : ''}${uncertainty}` : `KONOR:${contextText} review decisions linked to your saved mistakes and compare them with the base chart.${errors.length ? ` Recorded themes: ${errors.join(', ')}.` : ''}${uncertainty}`;
  if (/діапазон|диапазон|range/i.test(question)) return ua ? `KONOR:${contextText} адаптований діапазон — навчальна рекомендація на основі спостережень, а не GTO-рішення.${uncertainty}` : `KONOR:${contextText} the adapted range is an observation-based educational recommendation, not a GTO solution.${uncertainty}`;
  return ua ? `KONOR:${contextText} оцінюй дію за доступними частотами стратегії та лінією розіграшу, а не за результатом банку.${uncertainty}` : `KONOR:${contextText} evaluate the action from the available strategy frequencies and the line, not from the pot result.${uncertainty}`;
}
async function consumePersistentQuota(userId: number): Promise<boolean> {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.rpc("consume_konor_ai_quota", {
      p_user_id: userId,
      p_user_limit: Number(process.env.KONOR_AI_PER_DAY ?? 20),
      p_global_limit: Number(process.env.KONOR_AI_GLOBAL_DAILY_LIMIT ?? 1000),
    });
    if (error || !Array.isArray(data) || data.length === 0) return false;
    return data[0]?.allowed === true;
  } catch {
    return false;
  }
}
export async function POST(request: NextRequest) {
  try {
    const initData = request.headers.get("x-telegram-init-data");
    if (!initData)
      return NextResponse.json(
        { error: "Telegram authentication required" },
        { status: 401 },
      );
    const user = verifyTelegramData(initData);
    if (!user)
      return NextResponse.json(
        { error: "Invalid Telegram authentication" },
        { status: 401 },
      );
    if (!(await consumePersistentQuota(user.id))) {
      const body = (await request.clone().json().catch(() => ({}))) as { context?: { language?: unknown } }
      const ua = body.context?.language !== 'en'
      return NextResponse.json({
        answer: ua
          ? 'KONOR: зараз доступний алгоритмічний тренер. Точне пояснення AI тимчасово недоступне.'
          : 'KONOR: the algorithmic coach is available now. The AI explanation is temporarily unavailable.',
        source: "algorithmic-fallback", aiAvailable: false, fallback: true,
      });
    }
    const now = Date.now();
    const bucket = buckets.get(user.id);
    const perMinute = Number(process.env.KONOR_AI_PER_MINUTE ?? 12);
    if (!bucket || now - bucket.started > 60_000)
      buckets.set(user.id, { started: now, count: 1 });
    else {
      bucket.count++;
      if (bucket.count > perMinute)
        return NextResponse.json(
          { error: "Coach rate limit reached" },
          { status: 429 },
        );
    }
    const day = new Date().toISOString().slice(0, 10);
    const userDay = dailyUsers.get(user.id);
    const perDay = Number(process.env.KONOR_AI_PER_DAY ?? 20);
    if (!userDay || userDay.day !== day)
      dailyUsers.set(user.id, { day, count: 1 });
    else {
      userDay.count++;
      if (userDay.count > perDay)
        return NextResponse.json(
          { error: "Coach daily user limit reached", fallback: true },
          { status: 429 },
        );
    }
    if (day !== globalDay) {
      globalDay = day;
      globalCount = 0;
    }
    const globalLimit = Number(process.env.KONOR_AI_GLOBAL_DAILY_LIMIT ?? 1000);
    if (globalCount >= globalLimit)
      return NextResponse.json(
        { error: "Coach daily capacity reached", fallback: true },
        { status: 429 },
      );
    const body = (await request.json()) as {
      question?: unknown;
      context?: unknown;
    };
    const question =
      typeof body.question === "string"
        ? body.question
            .replace(/(telegram|user|id|token|пароль|email)\s*[:=].*/gi, "")
            .slice(0, 240)
        : "";
    const raw =
      body.context && typeof body.context === "object"
        ? (body.context as Record<string, unknown>)
        : {};
    const allowed = [
      "rank",
      "street",
      "position",
      "action",
      "scenario",
      "baseStrategy",
      "adaptedStrategy",
      "ev",
      "evConfidence",
      "errors",
      "opponentStats",
      "program",
      "learningLevel",
      "language",
    ];
    const context = Object.fromEntries(
      Object.entries(raw)
        .filter(([key]) => allowed.includes(key))
        .map(([key, value]) => [
          key,
          typeof value === "string" ? value.slice(0, 800) : value,
        ]),
    );
    const fallbackAnswer = fallback(question, context);
    const enabled =
      process.env.KONOR_AI_ENABLED === "true" &&
      Boolean(process.env.GROQ_API_KEY);
    if (!enabled)
      return NextResponse.json({
        answer: fallbackAnswer,
        source: "algorithmic-fallback",
        aiAvailable: false,
        provider: null,
      });
    globalCount++;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8_000);
    try {
      const response = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${process.env.GROQ_API_KEY}`,
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: process.env.GROQ_MODEL ?? "openai/gpt-oss-120b",
            temperature: 0.2,
          reasoning_effort: "low",
          max_completion_tokens: 900,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: SYSTEM_PROMPT },
              { role: "user", content: JSON.stringify({ question, context }) },
            ],
          }),
        },
      );
      if (
        response.status === 401 ||
        response.status === 429 ||
        response.status >= 500
      )
        return NextResponse.json({
          answer: fallbackAnswer,
          source: "algorithmic-fallback",
          aiAvailable: false,
        });
      if (!response.ok)
        return NextResponse.json({
          answer: fallbackAnswer,
          source: "algorithmic-fallback",
          aiAvailable: false,
        });
      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      try {
        const parsed = JSON.parse(data.choices?.[0]?.message?.content ?? "");
        if (
          typeof parsed.answer !== "string" ||
          !["exact", "model-dependent", "insufficient"].includes(
            parsed.confidence,
          )
        )
          throw new Error("Invalid coach schema");
        return NextResponse.json({
          answer: parsed.answer.slice(0, 1200),
          confidence: parsed.confidence,
          source: "groq",
          aiAvailable: true,
          provider: "groq",
          model: process.env.GROQ_MODEL ?? "openai/gpt-oss-120b",
        });
      } catch {
        return NextResponse.json({
          answer: fallbackAnswer,
          source: "algorithmic-fallback",
          aiAvailable: false,
        });
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return NextResponse.json({ error: "Coach unavailable" }, { status: 503 });
  }
}
