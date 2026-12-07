import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  connectToDatabase: vi.fn(),
  find: vi.fn(),
  create: vi.fn(),
  findOneAndUpdate: vi.fn(),
  findOneAndDelete: vi.fn(),
}));

vi.mock("next-auth", () => ({
  getServerSession: mocks.getServerSession,
}));

vi.mock("@/lib/auth", () => ({
  authOptions: {},
}));

vi.mock("@/lib/mongodb", () => ({
  connectToDatabase: mocks.connectToDatabase,
}));

vi.mock("@/models", () => ({
  FoodLogEntry: {
    find: mocks.find,
    create: mocks.create,
    findOneAndUpdate: mocks.findOneAndUpdate,
    findOneAndDelete: mocks.findOneAndDelete,
  },
}));

import { GET, POST } from "../app/api/food-log/route";
import {
  DELETE,
  PATCH,
} from "../app/api/food-log/[entryId]/route";

const entryId = "507f1f77bcf86cd799439011";

function request(url: string, method: string, body?: unknown) {
  return new NextRequest(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe("Food Log API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getServerSession.mockResolvedValue({ user: { id: "user-a" } });
    mocks.connectToDatabase.mockResolvedValue(undefined);
  });

  it("requires authentication for reads", async () => {
    mocks.getServerSession.mockResolvedValue(null);

    const response = await GET(request("http://localhost/api/food-log", "GET"));

    expect(response.status).toBe(401);
    expect(mocks.connectToDatabase).not.toHaveBeenCalled();
  });

  it("scopes daily reads to the authenticated user and UTC date", async () => {
    const query = {
      sort: vi.fn(),
      lean: vi.fn().mockResolvedValue([]),
    };
    query.sort.mockReturnValue(query);
    mocks.find.mockReturnValue(query);

    const response = await GET(
      request("http://localhost/api/food-log?date=2026-12-04", "GET")
    );

    expect(response.status).toBe(200);
    expect(mocks.find).toHaveBeenCalledWith({
      userId: "user-a",
      date: {
        $gte: new Date("2026-12-04T00:00:00.000Z"),
        $lt: new Date("2026-12-05T00:00:00.000Z"),
      },
    });
  });

  it.each(["2026-02-31", ""])(
    "rejects invalid date filter %j without querying the database",
    async date => {
      const response = await GET(
        request(`http://localhost/api/food-log?date=${date}`, "GET")
      );

      expect(response.status).toBe(400);
      expect(mocks.find).not.toHaveBeenCalled();
    }
  );

  it("creates an entry with unknown calories when calories are omitted", async () => {
    mocks.create.mockResolvedValue({
      _id: entryId,
      date: new Date("2026-12-04T00:00:00.000Z"),
      mealType: "Lunch",
      items: [{ name: "Rice", quantity: null }],
      calories: null,
      caloriesSource: "unknown",
      notes: null,
    });

    const response = await POST(
      request("http://localhost/api/food-log", "POST", {
        date: "2026-12-04",
        mealType: "Lunch",
        items: [{ name: " Rice " }],
      })
    );
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-a",
        calories: null,
        caloriesSource: "unknown",
        items: [{ name: "Rice", quantity: null }],
      })
    );
    expect(data.calories).toBeNull();
  });

  it("creates water entries in milliliters without meal or calorie data", async () => {
    mocks.create.mockResolvedValue({
      _id: entryId,
      entryType: "water",
      waterAmountMl: 350,
      items: [],
      calories: null,
      caloriesSource: "unknown",
    });

    const response = await POST(
      request("http://localhost/api/food-log", "POST", {
        entryType: "water",
        date: "2026-12-04",
        waterAmountMl: 350,
      })
    );
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-a",
        entryType: "water",
        waterAmountMl: 350,
        items: [],
        calories: null,
        caloriesSource: "unknown",
      })
    );
    expect(data.waterAmountMl).toBe(350);
  });

  it.each([0, 250.5, "250"])(
    "rejects invalid water amounts: %j",
    async waterAmountMl => {
      const response = await POST(
        request("http://localhost/api/food-log", "POST", {
          entryType: "water",
          date: "2026-12-04",
          waterAmountMl,
        })
      );

      expect(response.status).toBe(400);
      expect(mocks.create).not.toHaveBeenCalled();
    }
  );

  it.each([
    ["invalid meal", { date: "2026-12-04", mealType: "Brunch", items: [{ name: "Toast" }] }],
    ["negative calories", { date: "2026-12-04", mealType: "Breakfast", items: [{ name: "Toast" }], calories: -1 }],
    ["missing item name", { date: "2026-12-04", mealType: "Breakfast", items: [{ name: " " }] }],
    ["impossible date", { date: "2026-02-31", mealType: "Breakfast", items: [{ name: "Toast" }] }],
  ])("rejects %s on creation", async (_caseName, body) => {
    const response = await POST(
      request("http://localhost/api/food-log", "POST", body)
    );

    expect(response.status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("scopes updates to the authenticated user and allows calories to be unknown", async () => {
    mocks.findOneAndUpdate.mockResolvedValue({
      _id: entryId,
      calories: null,
      caloriesSource: "unknown",
    });

    const response = await PATCH(
      request(`http://localhost/api/food-log/${entryId}`, "PATCH", {
        calories: null,
      }),
      { params: Promise.resolve({ entryId }) }
    );

    expect(response.status).toBe(200);
    expect(mocks.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: entryId, userId: "user-a" },
      { $set: { calories: null, caloriesSource: "unknown" } },
      { new: true, runValidators: true }
    );
  });

  it("updates water amounts without attaching meal or calorie fields", async () => {
    mocks.findOneAndUpdate.mockResolvedValue({
      _id: entryId,
      entryType: "water",
      waterAmountMl: 500,
    });

    const response = await PATCH(
      request(`http://localhost/api/food-log/${entryId}`, "PATCH", {
        entryType: "water",
        waterAmountMl: 500,
      }),
      { params: Promise.resolve({ entryId }) }
    );

    expect(response.status).toBe(200);
    expect(mocks.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: entryId, userId: "user-a" },
      {
        $set: {
          entryType: "water",
          waterAmountMl: 500,
          mealType: null,
          items: [],
          calories: null,
          caloriesSource: "unknown",
        },
      },
      { new: true, runValidators: true }
    );
  });

  it("does not delete an entry owned by another user", async () => {
    mocks.findOneAndDelete.mockResolvedValue(null);

    const response = await DELETE(
      request(`http://localhost/api/food-log/${entryId}`, "DELETE"),
      { params: Promise.resolve({ entryId }) }
    );

    expect(response.status).toBe(404);
    expect(mocks.findOneAndDelete).toHaveBeenCalledWith({
      _id: entryId,
      userId: "user-a",
    });
  });
});
