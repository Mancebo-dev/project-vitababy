"use client";

import type { Review } from "@prisma/client";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { Switch } from "@/components/ui/switch";
import { deleteReview, toggleHighlight } from "../actions";
import { EditReviewModal } from "./EditReviewModal";
import { ShareStoryModal } from "./ShareStoryModal";

export function DepoimentoItem({
  review,
}: {
  review: Review & { client?: { name: string; childName?: string | null } };
}) {
  const [loading, setLoading] = useState(false);

  const handleToggle = async () => {
    setLoading(true);
    try {
      await toggleHighlight(review.id, review.isHighlighted);
    } catch (_error) {
      alert("Erro ao alterar destaque.");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (confirm("Deseja realmente excluir este depoimento?")) {
      setLoading(true);
      try {
        await deleteReview(review.id);
      } catch (_error) {
        alert("Erro ao excluir.");
        setLoading(false);
      }
    }
  };

  return (
    <div
      className={`p-4 sm:p-6 transition-colors flex flex-col sm:flex-row gap-4 sm:gap-6 ${
        review.isHighlighted
          ? "bg-amber-50/30"
          : "bg-white hover:bg-slate-50/50"
      }`}
    >
      <div className="flex-1 min-w-0 space-y-3">
        <div className="flex flex-wrap items-start sm:items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-600 uppercase shrink-0">
              {review.client?.name?.charAt(0) || "C"}
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-slate-900 flex flex-wrap items-center gap-2 min-w-0">
                <span className="break-words">
                  {review.client?.name || "Desconhecido"}
                </span>
                {review.client?.childName && (
                  <span className="text-xs font-normal text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                    Mãe/Pai do(a) {review.client.childName}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {format(new Date(review.createdAt), "dd 'de' MMMM, yyyy", {
                  locale: ptBR,
                })}
              </p>
            </div>
          </div>

          <div className="flex text-amber-400 shrink-0">
            {[1, 2, 3, 4, 5].map((starIndex) => (
              <Star
                key={`star-${review.id}-${starIndex}`}
                className={`w-4 h-4 ${
                  starIndex <= review.rating ? "fill-current" : "text-slate-200"
                }`}
              />
            ))}
          </div>
        </div>

        <p className="text-slate-700 leading-relaxed italic text-sm sm:text-base break-words">
          &ldquo;{review.comment}&rdquo;
        </p>
      </div>

      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 border-t sm:border-t-0 sm:border-l border-slate-100 pt-3 sm:pt-0 sm:pl-6 shrink-0">
        <div className="flex items-center gap-2 min-h-[36px]">
          <Switch
            checked={review.isHighlighted}
            onCheckedChange={handleToggle}
            disabled={loading}
          />
          <span className="text-sm font-medium text-slate-600">Destaque</span>
        </div>

        <div className="flex items-center gap-1 sm:gap-2 flex-wrap">
          <EditReviewModal review={review} />
          <ShareStoryModal review={review} />

          <button
            type="button"
            onClick={handleDelete}
            disabled={loading}
            aria-label="Excluir depoimento"
            className="p-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-full transition-colors cursor-pointer"
            title="Excluir depoimento"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
