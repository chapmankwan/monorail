import { PageHeader } from "@/app/components/page-header";
import FoodLog from "@/app/components/food-log";

export default function FoodLogHistoryPage() {
  return (
    <main className="max-w-4xl mx-auto px-4 py-8 flex flex-col gap-4">
      <PageHeader title="Food Log History" />
      <FoodLog showDayNavigation />
    </main>
  );
}
