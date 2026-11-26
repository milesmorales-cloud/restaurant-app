import { fetchMenu } from "@/lib/api";
import type { Category } from "@/types/api";
import { MenuContent } from "./components/MenuContent";

export default async function MenuPage() {
  const data = await fetchMenu();
  const categories: Category[] = data.menu || [];

  if (!categories.length) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 text-center">
        <p className="text-ink-muted">Unable to load menu. Please try again later.</p>
      </div>
    );
  }

  return <MenuContent categories={categories} />;
}
