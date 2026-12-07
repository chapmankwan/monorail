import "@/models";

import { authOptions } from "@/lib/auth";
import { parseUTCDateParam } from "@/lib/date";
import { connectToDatabase } from "@/lib/mongodb";
import { FoodLogEntry } from "@/models";
import { getServerSession } from "next-auth";
import { NextRequest, NextResponse } from "next/server";

const mealTypes = ["Breakfast", "Lunch", "Dinner", "Snack"] as const;

function validateEntryBody(body: Record<string, unknown>) {
  const entryType = body.entryType ?? "meal";
  if (entryType !== "meal" && entryType !== "water") {
    return "entryType must be meal or water";
  }

  if (entryType === "water") {
    if (
      typeof body.waterAmountMl !== "number" ||
      !Number.isInteger(body.waterAmountMl) ||
      body.waterAmountMl < 1
    ) {
      return "waterAmountMl must be a positive whole number";
    }

    if (body.calories !== undefined && body.calories !== null) {
      return "water entries cannot have calories";
    }
    if (body.caloriesSource !== undefined && body.caloriesSource !== "unknown") {
      return "water entries must use unknown caloriesSource";
    }
    if (body.mealType !== undefined || body.items !== undefined) {
      return "water entries cannot contain meal fields";
    }

    return null;
  }

  if (body.waterAmountMl !== undefined) {
    return "meal entries cannot have a water amount";
  }

  if (!mealTypes.includes(body.mealType as (typeof mealTypes)[number])) {
    return "mealType must be Breakfast, Lunch, Dinner, or Snack";
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return "items must contain at least one food item";
  }

  for (const item of body.items) {
    if (
      typeof item !== "object" ||
      item === null ||
      typeof (item as { name?: unknown }).name !== "string" ||
      !(item as { name: string }).name.trim()
    ) {
      return "each item must have a name";
    }
  }

  if (
    body.calories !== undefined &&
    body.calories !== null &&
    (typeof body.calories !== "number" ||
      !Number.isFinite(body.calories) ||
      body.calories < 0)
  ) {
    return "calories must be a non-negative number";
  }

  if (
    body.caloriesSource !== undefined &&
    !["manual", "estimated", "unknown"].includes(body.caloriesSource as string)
  ) {
    return "caloriesSource must be manual, estimated, or unknown";
  }

  return null;
}

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();

    const dateParam = new URL(req.url).searchParams.get("date");
    const filter: Record<string, unknown> = { userId: session.user.id };

    if (dateParam !== null) {
      const date = parseUTCDateParam(dateParam);
      if (!date) {
        return NextResponse.json({ error: "date must use YYYY-MM-DD" }, { status: 400 });
      }

      const nextDate = new Date(date);
      nextDate.setUTCDate(nextDate.getUTCDate() + 1);
      filter.date = { $gte: date, $lt: nextDate };
    }

    const entries = await FoodLogEntry.find(filter)
      .sort({ date: -1, createdAt: -1 })
      .lean();

    return NextResponse.json(
      entries.map((entry) => ({ ...entry, entryType: entry.entryType ?? "meal" })),
      { status: 200 }
    );
  } catch (error) {
    console.error("Error in GET /api/food-log:", error);
    return NextResponse.json({ message: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json() as Record<string, unknown>;
    const validationError = validateEntryBody(body);
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    const date = typeof body.date === "string" ? parseUTCDateParam(body.date) : null;
    if (!date) {
      return NextResponse.json({ error: "date must use YYYY-MM-DD" }, { status: 400 });
    }

    await connectToDatabase();

    const itemInput = body.items as Array<{ name: string; quantity?: unknown }>;
    const notes =
      typeof body.notes === "string" && body.notes.trim()
        ? body.notes.trim()
        : null;
    const entryType = body.entryType ?? "meal";
    const entry = entryType === "water"
      ? await FoodLogEntry.create({
          userId: session.user.id,
          date,
          entryType,
          waterAmountMl: body.waterAmountMl,
          items: [],
          calories: null,
          caloriesSource: "unknown",
          notes,
        })
      : await FoodLogEntry.create({
          userId: session.user.id,
          date,
          entryType,
          mealType: body.mealType,
          items: itemInput.map((item) => ({
            name: item.name.trim(),
            quantity:
              typeof item.quantity === "string" && item.quantity.trim()
                ? item.quantity.trim()
                : null,
          })),
          calories: body.calories ?? null,
          caloriesSource:
            body.calories == null
              ? "unknown"
              : (body.caloriesSource as "manual" | "estimated") ?? "manual",
          notes,
        });

    return NextResponse.json(entry, { status: 201 });
  } catch (error) {
    console.error("Error in POST /api/food-log:", error);
    return NextResponse.json({ message: "Internal Server Error" }, { status: 500 });
  }
}
