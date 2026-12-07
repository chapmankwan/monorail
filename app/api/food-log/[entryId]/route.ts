import "@/models";

import mongoose from "mongoose";
import { authOptions } from "@/lib/auth";
import { parseUTCDateParam } from "@/lib/date";
import { connectToDatabase } from "@/lib/mongodb";
import { FoodLogEntry } from "@/models";
import { getServerSession } from "next-auth";
import { NextRequest, NextResponse } from "next/server";

const mealTypes = ["Breakfast", "Lunch", "Dinner", "Snack"] as const;

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ entryId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { entryId } = await params;
    if (!mongoose.Types.ObjectId.isValid(entryId)) {
      return NextResponse.json({ error: "Invalid food log entry" }, { status: 400 });
    }

    const body = await req.json() as Record<string, unknown>;
    const update: Record<string, unknown> = {};

    if (body.entryType !== undefined) {
      if (body.entryType !== "meal" && body.entryType !== "water") {
        return NextResponse.json({ error: "entryType must be meal or water" }, { status: 400 });
      }

      if (body.entryType === "water") {
        if (
          typeof body.waterAmountMl !== "number" ||
          !Number.isInteger(body.waterAmountMl) ||
          body.waterAmountMl < 1
        ) {
          return NextResponse.json(
            { error: "waterAmountMl must be a positive whole number" },
            { status: 400 }
          );
        }
        if (body.calories !== undefined && body.calories !== null) {
          return NextResponse.json({ error: "water entries cannot have calories" }, { status: 400 });
        }
        if (body.caloriesSource !== undefined && body.caloriesSource !== "unknown") {
          return NextResponse.json({ error: "water entries must use unknown caloriesSource" }, { status: 400 });
        }
        if (body.mealType !== undefined || body.items !== undefined) {
          return NextResponse.json({ error: "water entries cannot contain meal fields" }, { status: 400 });
        }

        update.entryType = "water";
        update.waterAmountMl = body.waterAmountMl;
        update.mealType = null;
        update.items = [];
        update.calories = null;
        update.caloriesSource = "unknown";
      } else {
        if (body.waterAmountMl !== undefined) {
          return NextResponse.json({ error: "meal entries cannot have a water amount" }, { status: 400 });
        }
        const validationError = validateMealEntryBody(body);
        if (validationError) {
          return NextResponse.json({ error: validationError }, { status: 400 });
        }
        update.entryType = "meal";
        update.waterAmountMl = null;
      }
    } else if (body.waterAmountMl !== undefined) {
      return NextResponse.json({ error: "entryType is required for water amounts" }, { status: 400 });
    }

    if (body.mealType !== undefined) {
      if (body.entryType === "water") {
        return NextResponse.json({ error: "water entries cannot have a mealType" }, { status: 400 });
      }
      if (!mealTypes.includes(body.mealType as (typeof mealTypes)[number])) {
        return NextResponse.json({ error: "Invalid mealType" }, { status: 400 });
      }
      update.mealType = body.mealType;
    }

    if (body.date !== undefined) {
      if (typeof body.date !== "string") {
        return NextResponse.json({ error: "date must use YYYY-MM-DD" }, { status: 400 });
      }
      const date = parseUTCDateParam(body.date);
      if (!date) {
        return NextResponse.json({ error: "date must use YYYY-MM-DD" }, { status: 400 });
      }
      update.date = date;
    }

    if (body.items !== undefined && body.entryType !== "water") {
      if (!Array.isArray(body.items) || body.items.length === 0) {
        return NextResponse.json({ error: "items must contain at least one food item" }, { status: 400 });
      }

      const items = body.items.map((item: unknown) => {
        if (
          typeof item !== "object" ||
          item === null ||
          typeof (item as { name?: unknown }).name !== "string" ||
          !(item as { name: string }).name.trim()
        ) {
          return null;
        }

        const input = item as { name: string; quantity?: unknown };
        return {
          name: input.name.trim(),
          quantity:
            typeof input.quantity === "string" && input.quantity.trim()
              ? input.quantity.trim()
              : null,
        };
      });

      if (items.includes(null)) {
        return NextResponse.json({ error: "each item must have a name" }, { status: 400 });
      }
      update.items = items;
    }

    if (body.calories !== undefined && body.entryType !== "water") {
      if (
        body.calories !== null &&
        (typeof body.calories !== "number" ||
          !Number.isFinite(body.calories) ||
          body.calories < 0)
      ) {
        return NextResponse.json({ error: "calories must be a non-negative number" }, { status: 400 });
      }
      update.calories = body.calories;
      update.caloriesSource =
        body.calories === null
          ? "unknown"
          : (body.caloriesSource ?? "manual");
    }

    if (body.caloriesSource !== undefined && body.entryType !== "water") {
      if (!["manual", "estimated", "unknown"].includes(body.caloriesSource as string)) {
        return NextResponse.json({ error: "Invalid caloriesSource" }, { status: 400 });
      }
      update.caloriesSource = body.caloriesSource;
    }

    if (body.notes !== undefined) {
      update.notes =
        typeof body.notes === "string" && body.notes.trim()
          ? body.notes.trim()
          : null;
    }

    await connectToDatabase();
    const entry = await FoodLogEntry.findOneAndUpdate(
      { _id: entryId, userId: session.user.id },
      { $set: update },
      { new: true, runValidators: true }
    );

    if (!entry) {
      return NextResponse.json({ error: "Food log entry not found" }, { status: 404 });
    }

    return NextResponse.json(entry, { status: 200 });
  } catch (error) {
    console.error("Error in PATCH /api/food-log/[entryId]:", error);
    return NextResponse.json({ message: "Internal Server Error" }, { status: 500 });
  }
}

function validateMealEntryBody(body: Record<string, unknown>) {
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

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ entryId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { entryId } = await params;
    if (!mongoose.Types.ObjectId.isValid(entryId)) {
      return NextResponse.json({ error: "Invalid food log entry" }, { status: 400 });
    }

    await connectToDatabase();
    const entry = await FoodLogEntry.findOneAndDelete({
      _id: entryId,
      userId: session.user.id,
    });

    if (!entry) {
      return NextResponse.json({ error: "Food log entry not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error("Error in DELETE /api/food-log/[entryId]:", error);
    return NextResponse.json({ message: "Internal Server Error" }, { status: 500 });
  }
}
