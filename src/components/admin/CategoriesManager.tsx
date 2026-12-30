"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Save } from "lucide-react";
import {
  createCategoryAction,
  deleteCategoryAction,
  updateCategoryAction,
} from "@/lib/actions/categories";
import type { Category, SectionGroup } from "@/types/portfolio";

export function CategoriesManager({
  initialCategories,
}: {
  initialCategories: Category[];
}) {
  const router = useRouter();
  const [categories, setCategories] = useState(initialCategories);
  const [newName, setNewName] = useState("");
  const [newGroup, setNewGroup] = useState<SectionGroup>("projects");
  const [newOrder, setNewOrder] = useState<number>(
    initialCategories.length + 1
  );
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatus(null);
    startTransition(async () => {
      try {
        const created = await createCategoryAction({
          name: newName,
          section_group: newGroup,
          sort_order: newOrder,
        });
        setCategories((prev) => [...prev, created as Category]);
        setNewName("");
        setNewOrder((n) => n + 1);
        setStatus("Category added.");
        router.refresh();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to add category."
        );
      }
    });
  }

  function handleUpdate(cat: Category) {
    setError(null);
    setStatus(null);
    startTransition(async () => {
      try {
        await updateCategoryAction({
          id: cat.id,
          name: cat.name,
          section_group: cat.section_group,
          sort_order: cat.sort_order,
        });
        setStatus(`Saved "${cat.name}".`);
        router.refresh();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to update category."
        );
      }
    });
  }

  function handleDelete(id: string) {
    setError(null);
    setStatus(null);
    startTransition(async () => {
      try {
        await deleteCategoryAction(id);
        setCategories((prev) => prev.filter((c) => c.id !== id));
        setStatus("Category removed.");
        router.refresh();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to delete category."
        );
      }
    });
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-[#B08D57]/20 pb-6">
        <p className="text-[11px] font-medium tracking-[0.24em] text-[#B08D57] uppercase">
          Taxonomy
        </p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-[#F3EFE6] sm:text-3xl">
          Categories
        </h1>
      </div>

      {error && (
        <div
          role="alert"
          className="border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200"
        >
          {error}
        </div>
      )}
      {status && (
        <div
          role="status"
          className="border border-[#B08D57]/50 bg-[#B08D57]/10 px-4 py-3 text-xs text-[#E6D5B8]"
        >
          {status}
        </div>
      )}

      {/* Add new category */}
      <form
        onSubmit={handleCreate}
        className="grid gap-3 border border-[#242426] bg-[#242426]/20 p-5 sm:grid-cols-12 sm:items-end"
      >
        <div className="sm:col-span-5">
          <label className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase">
            New Category Name
          </label>
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="e.g. Research Papers"
            className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-3 py-2.5 text-sm text-[#F3EFE6] outline-none focus:border-[#B08D57]"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase">
            Section Group
          </label>
          <select
            value={newGroup}
            onChange={(e) => setNewGroup(e.target.value as SectionGroup)}
            className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-3 py-2.5 text-sm text-[#F3EFE6]"
          >
            <option value="projects">Projects</option>
            <option value="achievements">Achievements</option>
            <option value="experience">Experience</option>
            <option value="general">General</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] tracking-[0.14em] text-[#D8D1C4] uppercase">
            Order
          </label>
          <input
            type="number"
            value={newOrder}
            onChange={(e) => setNewOrder(Number(e.target.value) || 0)}
            className="mt-2 w-full border border-[#242426] bg-[#0B0B0C] px-3 py-2.5 text-sm text-[#F3EFE6]"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex w-full items-center justify-center gap-1.5 border border-[#B08D57] bg-[#B08D57] px-4 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#0B0B0C] uppercase hover:bg-[#92713D] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </div>
      </form>

      {/* Existing categories */}
      <div className="divide-y divide-[#242426] border border-[#242426] bg-[#242426]/15">
        {categories.map((cat) => (
          <div
            key={cat.id}
            className="grid gap-3 p-4 sm:grid-cols-12 sm:items-center"
          >
            <input
              type="text"
              value={cat.name}
              onChange={(e) =>
                setCategories((prev) =>
                  prev.map((c) =>
                    c.id === cat.id ? { ...c, name: e.target.value } : c
                  )
                )
              }
              className="border border-[#242426] bg-[#0B0B0C] px-3 py-2 text-sm text-[#F3EFE6] sm:col-span-5"
            />
            <select
              value={cat.section_group}
              onChange={(e) =>
                setCategories((prev) =>
                  prev.map((c) =>
                    c.id === cat.id
                      ? { ...c, section_group: e.target.value as SectionGroup }
                      : c
                  )
                )
              }
              className="border border-[#242426] bg-[#0B0B0C] px-3 py-2 text-xs text-[#D8D1C4] sm:col-span-3"
            >
              <option value="projects">Projects</option>
              <option value="achievements">Achievements</option>
              <option value="experience">Experience</option>
              <option value="general">General</option>
            </select>
            <input
              type="number"
              value={cat.sort_order}
              onChange={(e) =>
                setCategories((prev) =>
                  prev.map((c) =>
                    c.id === cat.id
                      ? { ...c, sort_order: Number(e.target.value) || 0 }
                      : c
                  )
                )
              }
              className="border border-[#242426] bg-[#0B0B0C] px-3 py-2 text-xs text-[#F3EFE6] sm:col-span-2"
            />
            <div className="flex justify-end gap-2 sm:col-span-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleUpdate(cat)}
                title="Save category"
                className="border border-[#B08D57]/40 bg-[#B08D57]/10 p-2 text-[#E6D5B8] hover:bg-[#B08D57] hover:text-[#0B0B0C]"
              >
                <Save className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleDelete(cat.id)}
                title="Delete category"
                className="border border-[#242426] p-2 text-[#D8D1C4] hover:border-red-500/50 hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
