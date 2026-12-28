// Shared layout for document editors, matching the Quotation editor / BOQ workspace.
import { ArrowLeft, Plus } from "lucide-react";

export const inputCls =
  "w-full h-9 px-3 rounded-lg border border-[#B5C4B6] bg-white text-[13px] text-[#333333] placeholder:text-[#9AA8A0] focus:outline-none focus:ring-2 focus:ring-[#1F453B]/20 focus:border-[#1F453B]";
export const labelCls = "text-[11px] tracking-widest text-[#6B7B7C] mb-1";
export const thCls =
  "p-2.5 text-left text-[11px] tracking-widest text-[#6B7B7C] font-semibold";

export function EditorHeader({ back, onBack, crumb, busy, children }) {
  return (
    <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-[#B5C4B6]">
      <div className="min-h-14 py-2 px-4 lg:px-8 flex items-center gap-3 flex-wrap">
        <button
          type="button"
          onClick={onBack}
          disabled={busy}
          className="flex items-center gap-2 text-[13px] text-[#6B7B7C] hover:text-[#333333]"
        >
          <ArrowLeft size={15} /> {back}
        </button>
        <span className="hidden md:block text-[12px] text-[#333333] font-medium truncate">
          / {crumb}
        </span>
        <div className="ml-auto flex items-center gap-2">{children}</div>
      </div>
    </header>
  );
}

export function EditorHero({
  kind,
  status,
  number,
  title,
  totalLabel,
  total,
  sub,
  children,
}) {
  return (
    <section className="bc-card p-6 md:p-7">
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-8">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap text-[11.5px] font-semibold">
            <span className="font-normal tracking-widest text-[#6B7B7C]">
              {kind}
            </span>
            <span className="bg-[#EAEEF0] px-2.5 py-0.5 rounded-full text-[#333333]">
              {status}
            </span>
            {number && (
              <span className="border border-[#B5C4B6] px-2.5 py-0.5 rounded-md text-[#1F453B]">
                {number}
              </span>
            )}
          </div>
          <h2 className="text-[26px] font-bold text-[#333333] mt-2 truncate">
            {title}
          </h2>
          <div className="mt-5">{children}</div>
        </div>
        <div className="lg:border-l lg:border-[#B5C4B6]/60 lg:pl-8 lg:self-end">
          <div className="text-[11px] tracking-widest text-[#6B7B7C]">
            {totalLabel}
          </div>
          <div className="text-[36px] font-bold text-[#333333] tabular-nums leading-tight mt-1">
            {total}
          </div>
          <div className="text-[12px] text-[#6B7B7C] mt-1 tabular-nums">
            {sub}
          </div>
        </div>
      </div>
    </section>
  );
}

export function ActionRow({ label = "Add line", onAdd, hint, count }) {
  return (
    <div className="flex items-center gap-3 flex-wrap">
      <button
        type="button"
        onClick={onAdd}
        className="h-10 px-4 rounded-xl border-2 border-[#1F453B] text-[#333333] hover:bg-[#EAEEF0] text-[13px] font-semibold flex items-center gap-2"
      >
        <Plus size={14} /> {label}
      </button>
      <span className="text-[12px] text-[#6B7B7C]">{hint}</span>
      <span className="ml-auto text-[12px] text-[#6B7B7C] tabular-nums">
        {count} line items
      </span>
    </div>
  );
}
