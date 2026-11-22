"use client";

import { ChevronLeft } from "lucide-react";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function PDFPreviewModal({
  contractId,
  title,
}: {
  contractId: string;
  title: string;
}) {
  const [open, setOpen] = useState(false);
  const [previewKey, setPreviewKey] = useState<number>(0);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setPreviewKey(Date.now());
          setOpen(true);
        }}
        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors shadow-xs min-h-[38px] w-full sm:w-auto"
      >
        <span>Visualizar PDF</span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-5xl lg:max-w-6xl w-full h-[95vh] flex flex-col p-0 overflow-hidden bg-slate-100 rounded-2xl shadow-2xl">
          <DialogHeader className="pl-3 pr-12 sm:pl-6 sm:pr-14 py-3 border-b border-slate-200 bg-white flex flex-row items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold min-h-[36px] px-2.5 text-xs sm:text-sm shrink-0 cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-4 h-4 shrink-0" />
                <span>Voltar</span>
              </button>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0 flex-1">
                <DialogTitle className="text-sm sm:text-base font-bold text-slate-900 truncate max-w-full">
                  Visualização do Contrato — {title}
                </DialogTitle>
                <span className="text-[11px] font-semibold bg-slate-100 text-slate-600 px-2.5 py-0.5 rounded-full border border-slate-200 shrink-0">
                  Formato A4
                </span>
              </div>
            </div>
          </DialogHeader>
          <div className="flex-1 w-full bg-slate-200/70 overflow-hidden">
            {open && (
              <iframe
                key={previewKey}
                src={`/contrato/${contractId}?preview=1&v=${previewKey}`}
                className="w-full h-full border-0"
                title={`Contrato ${title}`}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
