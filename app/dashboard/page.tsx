"use client";

import { useEffect, useState, useCallback, useRef, type ReactNode } from "react";
import { toast } from "sonner";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowPathIcon, Bars3Icon } from "@heroicons/react/24/outline";

import {
  GreetingHeader,
  StreakCard,
  DailiesCard,
  OverdueCard,
  HeatmapCard,
} from "@/app/components";
import { DashboardSkeleton } from "./components/dashboard-skeleton";
import { QuickTasksCard } from "@/app/components/quick-tasks-card";
import FoodLog from "@/app/components/food-log";

import type { DailyListResult } from "@/lib/services/daily.service";
import type { StreakResult } from "@/lib/services/streak.service";
import type { OverdueTask } from "@/lib/services/task.service";
import type { TodayTasksResult } from "@/lib/services/today.service";

const DASHBOARD_WIDGET_IDS = [
  "streak",
  "dailies",
  "heatmap",
  "quick-tasks",
  "overdue",
  "food-log",
] as const;
type DashboardWidgetId = (typeof DASHBOARD_WIDGET_IDS)[number];

type DashboardColumnId = "left" | "right";
type DashboardWidgetColumns = Record<DashboardColumnId, DashboardWidgetId[]>;

const DEFAULT_WIDGET_COLUMNS: DashboardWidgetColumns = {
  left: ["streak", "heatmap", "overdue"],
  right: ["dailies", "quick-tasks", "food-log"],
};
const DASHBOARD_LAYOUT_STORAGE_KEY = "monorail:dashboard-layout";
const COLUMN_DROP_IDS: Record<DashboardColumnId, string> = {
  left: "dashboard-column-left",
  right: "dashboard-column-right",
};

function isDashboardWidgetId(id: string): id is DashboardWidgetId {
  return DASHBOARD_WIDGET_IDS.some((widgetId) => widgetId === id);
}

interface DashboardData {
  daily: DailyListResult | null;
  streak: StreakResult;
  overdue: OverdueTask[];
  today: TodayTasksResult;
}

interface HeatmapEntry {
  date: string;
  completedCount: number;
  totalCount: number;
}

function toLocalDateParam(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function normalizeWidgetOrder(value: unknown): DashboardWidgetId[] {
  if (!Array.isArray(value)) return DASHBOARD_WIDGET_IDS.slice();

  const savedIds = value.filter(
    (id): id is DashboardWidgetId =>
      typeof id === "string" && isDashboardWidgetId(id),
  );
  const uniqueIds = [...new Set(savedIds)];
  return [
    ...uniqueIds,
    ...DASHBOARD_WIDGET_IDS.filter((id) => !uniqueIds.includes(id)),
  ];
}

function getSavedWidgetColumns(): DashboardWidgetColumns {
  const saved = localStorage.getItem(DASHBOARD_LAYOUT_STORAGE_KEY);
  if (!saved) return DEFAULT_WIDGET_COLUMNS;

  const parsed: unknown = JSON.parse(saved);
  if (Array.isArray(parsed)) {
    const savedOrder = normalizeWidgetOrder(parsed);
    return {
      left: savedOrder.filter((_, index) => index % 2 === 0),
      right: savedOrder.filter((_, index) => index % 2 === 1),
    };
  }
  if (typeof parsed !== "object" || parsed === null) {
    return DEFAULT_WIDGET_COLUMNS;
  }

  const savedColumns = parsed as Record<string, unknown>;
  const left = normalizeWidgetOrder(savedColumns.left).filter((id) =>
    Array.isArray(savedColumns.left)
      ? savedColumns.left.includes(id)
      : false,
  );
  const seen = new Set(left);
  const right = normalizeWidgetOrder(savedColumns.right).filter((id) => {
    const isInRight = Array.isArray(savedColumns.right) &&
      savedColumns.right.includes(id);
    if (!isInRight || seen.has(id)) return false;
    seen.add(id);
    return true;
  });

  for (const id of DASHBOARD_WIDGET_IDS) {
    if (seen.has(id)) continue;
    (DEFAULT_WIDGET_COLUMNS.left.includes(id) ? left : right).push(id);
  }
  return { left, right };
}

function SortableDashboardWidget({
  id,
  isEditing,
  children,
}: {
  id: DashboardWidgetId;
  isEditing: boolean;
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: !isEditing });
  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    listeners?.onPointerDown?.(event);
  };
  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    listeners?.onKeyDown?.(event);
  };

  return (
    <div
      ref={setNodeRef}
      className="relative min-w-0"
      onPointerDown={isEditing ? handlePointerDown : undefined}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
        zIndex: isDragging ? 1 : undefined,
      }}
    >
      {isEditing && (
        <button
          type="button"
          {...attributes}
          onKeyDown={handleKeyDown}
          aria-label={`Reorder ${id.replace("-", " ")}`}
          className="absolute right-2 top-2 z-10 flex size-8 cursor-grab touch-none items-center justify-center rounded-md bg-mono-800/80 text-mono-300 hover:text-mono-100 active:cursor-grabbing"
        >
          <Bars3Icon className="size-4" />
        </button>
      )}
      {children}
    </div>
  );
}

function DashboardColumn({
  id,
  items,
  children,
}: {
  id: DashboardColumnId;
  items: DashboardWidgetId[];
  children: ReactNode;
}) {
  const { setNodeRef } = useDroppable({ id: COLUMN_DROP_IDS[id] });

  return (
    <div
      ref={items.length === 0 ? setNodeRef : undefined}
      className="flex min-h-24 min-w-0 flex-col gap-4"
    >
      <SortableContext items={items} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </div>
  );
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [heatmapData, setHeatmapData] = useState<HeatmapEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [widgetColumns, setWidgetColumns] = useState<DashboardWidgetColumns>(
    DEFAULT_WIDGET_COLUMNS,
  );
  const [dragPreviewColumns, setDragPreviewColumns] =
    useState<DashboardWidgetColumns | null>(null);
  const dragPreviewRef = useRef<DashboardWidgetColumns | null>(null);
  const [layoutLoaded, setLayoutLoaded] = useState(false);
  const [isRearranging, setIsRearranging] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const fetchDashboard = useCallback(async () => {
    setLoading(true);

    const today = new Date();
    const dateParam = toLocalDateParam(today);

    try {
      const localDateUtc = new Date(`${dateParam}T00:00:00`).toISOString();
      const [dailyRes, streakRes, overdueRes, todayRes, heatmapRes] = await Promise.all([
        fetch(`/api/daily?date=${dateParam}`),
        fetch(`/api/daily/streak?localDateUtc=${encodeURIComponent(localDateUtc)}`),
        fetch("/api/tasks/overdue"),
        fetch(`/api/tasks/today?date=${dateParam}`),
        fetch(`/api/daily/heatmap?date=${dateParam}`),
      ]);

      const failed = [
        !dailyRes.ok && "daily list",
        !streakRes.ok && "streak",
        !overdueRes.ok && "overdue tasks",
        !todayRes.ok && "quick tasks",
      ].filter(Boolean);

      if (failed.length > 0) {
        throw new Error(`Failed to load: ${failed.join(", ")}`);
      }

      const [daily, streak, overdue, todayTasks, heatmap] = await Promise.all([
        dailyRes.json(),
        streakRes.json(),
        overdueRes.json(),
        todayRes.json(),
        heatmapRes.ok ? heatmapRes.json() : [],
      ]);

      setData({ daily, streak, overdue, today: todayTasks });
      setHeatmapData(heatmap);
    } catch (err) {
      console.error("Dashboard fetch error:", err);
      toast.error("Failed to load dashboard", {
        description: err instanceof Error ? err.message : "Something went wrong.",
        action: {
          label: "Retry",
          onClick: fetchDashboard,
        },
      });
    } finally {
      setLoading(false);
    }
  }, []);
  
  const refreshStreaks = async () => {
    const today = new Date();
    const dateParam = toLocalDateParam(today);
    const localDateUtc = new Date(`${dateParam}T00:00:00`).toISOString();
    const res = await fetch(`/api/daily/streak?localDateUtc=${encodeURIComponent(localDateUtc)}`);
    const streakData = await res.json();
    setData((prev) => prev ? { ...prev, streak: streakData } : prev);
  };
  
  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    try {
      setWidgetColumns(getSavedWidgetColumns());
    } catch (err) {
      console.error("Failed to load dashboard layout:", err);
    } finally {
      setLayoutLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!layoutLoaded) return;
    try {
      localStorage.setItem(
        DASHBOARD_LAYOUT_STORAGE_KEY,
        JSON.stringify(widgetColumns),
      );
    } catch (err) {
      console.error("Failed to save dashboard layout:", err);
    }
  }, [layoutLoaded, widgetColumns]);

  const handleDragStart = () => {
    const preview = {
      left: [...widgetColumns.left],
      right: [...widgetColumns.right],
    };
    dragPreviewRef.current = preview;
    setDragPreviewColumns(preview);
  };

  const handleDragOver = ({ active, over }: DragOverEvent) => {
    const columns = dragPreviewRef.current;
    if (
      !columns ||
      !over ||
      typeof active.id !== "string" ||
      typeof over.id !== "string" ||
      !isDashboardWidgetId(active.id) ||
      active.id === over.id
    ) {
      return;
    }

    const activeId = active.id;
    const sourceColumn = (["left", "right"] as const).find((id) =>
      columns[id].includes(activeId),
    );
    const overWidgetId = isDashboardWidgetId(over.id) ? over.id : null;
    const targetColumn = (["left", "right"] as const).find(
      (id) =>
        over.id === COLUMN_DROP_IDS[id] ||
        (overWidgetId !== null && columns[id].includes(overWidgetId)),
    );
    if (!sourceColumn || !targetColumn || sourceColumn === targetColumn) return;

    const sourceItems = columns[sourceColumn];
    const targetItems = columns[targetColumn];
    const targetIndex = overWidgetId
      ? targetItems.indexOf(overWidgetId)
      : targetItems.length;
    if (targetIndex < 0) return;

    const preview = {
      ...columns,
      [sourceColumn]: sourceItems.filter((id) => id !== activeId),
      [targetColumn]: [
        ...targetItems.slice(0, targetIndex),
        activeId,
        ...targetItems.slice(targetIndex),
      ],
    };
    dragPreviewRef.current = preview;
    setDragPreviewColumns(preview);
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    const columns = dragPreviewRef.current ?? widgetColumns;
    if (
      over &&
      typeof active.id === "string" &&
      typeof over.id === "string" &&
      isDashboardWidgetId(active.id)
    ) {
      const activeId = active.id;
      const overId = over.id;
      const overWidgetId = isDashboardWidgetId(overId) ? overId : null;
      const sourceColumn = (["left", "right"] as const).find((id) =>
        columns[id].includes(activeId),
      );
      const targetColumn = (["left", "right"] as const).find(
        (id) =>
          overId === COLUMN_DROP_IDS[id] ||
          (overWidgetId !== null && columns[id].includes(overWidgetId)),
      );

      if (sourceColumn && targetColumn) {
        const sourceItems = columns[sourceColumn];
        if (sourceColumn === targetColumn && overWidgetId) {
          const oldIndex = sourceItems.indexOf(activeId);
          const newIndex = sourceItems.indexOf(overWidgetId);
          if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
            setWidgetColumns({
              ...columns,
              [sourceColumn]: arrayMove(sourceItems, oldIndex, newIndex),
            });
          } else if (dragPreviewRef.current) {
            setWidgetColumns(columns);
          }
        } else if (sourceColumn !== targetColumn) {
          const targetItems = columns[targetColumn];
          const targetIndex = overWidgetId
            ? targetItems.indexOf(overWidgetId)
            : targetItems.length;
          if (targetIndex >= 0) {
            setWidgetColumns({
              ...columns,
              [sourceColumn]: sourceItems.filter((id) => id !== activeId),
              [targetColumn]: [
                ...targetItems.slice(0, targetIndex),
                activeId,
                ...targetItems.slice(targetIndex),
              ],
            });
          }
        } else if (dragPreviewRef.current) {
          setWidgetColumns(columns);
        }
      }
    }

    dragPreviewRef.current = null;
    setDragPreviewColumns(null);
  };

  const handleDragCancel = () => {
    dragPreviewRef.current = null;
    setDragPreviewColumns(null);
  };

  const resetWidgetOrder = () => setWidgetColumns(DEFAULT_WIDGET_COLUMNS);

  if (loading) return <DashboardSkeleton />;

  // Data failed and toast is shown — render minimal shell so retry is clear
  if (!data) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8 flex flex-col gap-6">
        <GreetingHeader />
        <p className="text-sm text-zinc-400 dark:text-zinc-500">
          Could not load dashboard.{" "}
          <button
            onClick={fetchDashboard}
            className="underline underline-offset-2 text-zinc-600 dark:text-zinc-300"
          >
            Try again
          </button>
        </p>
      </div>
    );
  }

  const { daily, streak, overdue, today } = data;
  const displayedWidgetColumns = dragPreviewColumns ?? widgetColumns;

  const renderWidget = (id: DashboardWidgetId) => (
    <SortableDashboardWidget key={id} id={id} isEditing={isRearranging}>
      {id === "streak" && (
        <StreakCard
          globalStreak={streak.globalStreak}
          todayCompleted={streak.todayCompleted}
          todayTotal={streak.todayTotal}
          perHabit={streak.perHabit}
        />
      )}
      {id === "dailies" &&
        (daily ? (
          <DailiesCard
            dailyId={daily._id}
            tasks={daily.tasks}
            completedCount={daily.completedCount}
            totalCount={daily.totalCount}
            onHabitToggle={refreshStreaks}
          />
        ) : (
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
            <p className="text-xs font-medium uppercase text-zinc-400 dark:text-zinc-500 mb-4">
              Today&#39;s dailies
            </p>
            <p className="text-sm text-zinc-400 dark:text-zinc-500">
              No daily list for today yet.{" "}
              <a
                href="/daily"
                className="text-zinc-600 dark:text-zinc-300 underline underline-offset-2"
              >
                Visit dailies
              </a>{" "}
              to generate it.
            </p>
          </div>
        ))}
      {id === "heatmap" && <HeatmapCard heatmapData={heatmapData} />}
      {id === "quick-tasks" && (
        <QuickTasksCard listId={today.listId} initialTasks={today.tasks} />
      )}
      {id === "overdue" && <OverdueCard tasks={overdue} />}
      {id === "food-log" && <FoodLog compact showHistoryLink />}
    </SortableDashboardWidget>
  );

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 flex flex-col gap-2">
      <GreetingHeader />

      <button className="flex ml-auto gap-1 text-xs text-mono-400 hover:text-mono-200 transition-opacity cursor-pointer" onClick={fetchDashboard}>
        <ArrowPathIcon className="h-4 w-4" /> sync
      </button>

      <div className="flex items-center justify-end gap-3">
        {isRearranging && (
          <>
            <p className="mr-auto text-xs text-mono-400">
              Drag a card to rearrange it.
            </p>
            <button
              type="button"
              onClick={resetWidgetOrder}
              className="text-xs text-mono-400 hover:text-mono-200"
            >
              Reset
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => setIsRearranging((editing) => !editing)}
          className="text-xs text-mono-400 hover:text-mono-200"
        >
          {isRearranging ? "Done" : "Rearrange"}
        </button>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
          <DashboardColumn id="left" items={displayedWidgetColumns.left}>
            {displayedWidgetColumns.left.map(renderWidget)}
          </DashboardColumn>
          <DashboardColumn id="right" items={displayedWidgetColumns.right}>
            {displayedWidgetColumns.right.map(renderWidget)}
          </DashboardColumn>
        </div>
      </DndContext>
    </div>
  );
}