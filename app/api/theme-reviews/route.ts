import { NextResponse, type NextRequest } from "next/server";
import { reviewThemes, themeReviewRows } from "@/lib/themes/loadThemeReviews";

// GET /api/theme-reviews: the themes with sales. GET /api/theme-reviews?themeId=...: that theme's customers, each with its Theme Store review if any.
export async function GET(req: NextRequest) {
  const themeId = req.nextUrl.searchParams.get("themeId");
  try {
    if (!themeId) return NextResponse.json({ themes: await reviewThemes() });
    if (!/^[a-f0-9]{24}$/i.test(themeId)) return NextResponse.json({ error: "Unknown theme." }, { status: 400 });
    const data = await themeReviewRows(themeId);
    return data ? NextResponse.json(data) : NextResponse.json({ error: "Unknown theme." }, { status: 404 });
  } catch (e) {
    console.error("[theme-reviews]", e);
    return NextResponse.json({ error: "Could not load the reviews." }, { status: 500 });
  }
}
