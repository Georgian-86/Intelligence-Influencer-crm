"use client";

import { useEffect } from "react";
import { Printer } from "lucide-react";

/** Toolbar for the printable media kit. Opens the print dialog once on load (Save as PDF). */
export function PrintBar({ children, auto = true }: { children?: React.ReactNode; auto?: boolean }) {
  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(() => window.print(), 600);
    return () => clearTimeout(t);
  }, [auto]);
  return (
    <div className="print:hidden sticky top-0 z-10 border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex max-w-[860px] flex-wrap items-center gap-3 px-6 py-3">
        <span className="text-[13px] text-mute">Choose <strong className="text-ink">Save as PDF</strong> as the printer.</span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {children}
          <button onClick={() => window.print()} className="btn-primary btn-sm"><Printer className="h-3.5 w-3.5" /> Print or save PDF</button>
        </div>
      </div>
    </div>
  );
}
