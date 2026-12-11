import React from "react";

interface ProLedgerPreviewProps {
  className?: string;
}

export default function ProLedgerPreview({ className = "" }: ProLedgerPreviewProps) {
  return (
    <div className={`relative ${className}`}>
      <div className="w-full h-full bg-white rounded-lg border border-black/5 overflow-hidden flex flex-col">
        {/* Yellow accent line — matches InvoiceConstructionA4 */}
        <div className="h-[3px] w-full bg-gradient-to-r from-yellow-400 via-amber-300 to-transparent flex-shrink-0" />

        <div className="px-2 pt-1.5 pb-1 flex flex-col flex-1 min-h-0">
          {/* Header: logo placeholder + INVOICE */}
          <div className="flex items-start justify-between mb-1.5 flex-shrink-0">
            <div className="w-10 h-3 rounded border border-dashed border-slate-300 bg-slate-100" />
            <div className="text-right">
              <div className="text-[6px] font-semibold text-slate-800 tracking-wide">INVOICE</div>
              <div className="text-[3.5px] text-slate-500 tabular-nums">№ VI-2025-001</div>
              <div className="text-[3.5px] text-slate-500 tabular-nums">2025-01-15</div>
            </div>
          </div>

          {/* From / Bill to */}
          <div className="flex gap-1 mb-1.5 flex-shrink-0">
            <div className="flex-1 border border-dashed border-slate-300 rounded px-1 py-0.5 bg-slate-50">
              <div className="text-[3px] text-slate-400 mb-0.5">From</div>
              <div className="text-[4px] font-semibold text-slate-800">Ventira Ltd</div>
              <div className="text-[3px] text-slate-400">VAT GB123456789</div>
            </div>
            <div className="flex-1 border border-dashed border-slate-300 rounded px-1 py-0.5 bg-slate-50">
              <div className="text-[3px] text-slate-400 mb-0.5">Bill to</div>
              <div className="text-[4px] font-semibold text-slate-800">Client Co Ltd</div>
              <div className="text-[3px] text-slate-400">VAT GB987654321</div>
            </div>
          </div>

          {/* Items table */}
          <div className="flex-1 min-h-0">
            <div className="text-[3.5px] font-semibold text-slate-700 mb-0.5">Items</div>
            <div className="rounded border border-slate-200 overflow-hidden">
              {/* Header row */}
              <div className="grid grid-cols-[1fr_14px_28px_28px] bg-slate-50 border-b border-slate-200">
                <div className="px-1 py-0.5 text-[3px] text-slate-500">Description</div>
                <div className="px-1 py-0.5 text-[3px] text-slate-500 text-right">Qty</div>
                <div className="px-1 py-0.5 text-[3px] text-slate-500 text-right">Rate</div>
                <div className="px-1 py-0.5 text-[3px] text-slate-500 text-right">Total</div>
              </div>
              {/* Row 1 */}
              <div className="grid grid-cols-[1fr_14px_28px_28px]">
                <div className="px-1 py-0.5 text-[3.5px] text-slate-700">Design workshop</div>
                <div className="px-1 py-0.5 text-[3.5px] text-right tabular-nums">2</div>
                <div className="px-1 py-0.5 text-[3.5px] text-right tabular-nums">600</div>
                <div className="px-1 py-0.5 text-[3.5px] font-medium text-right tabular-nums">1 440</div>
              </div>
              {/* Row 2 */}
              <div className="grid grid-cols-[1fr_14px_28px_28px] bg-slate-50">
                <div className="px-1 py-0.5 text-[3.5px] text-slate-700">UI template</div>
                <div className="px-1 py-0.5 text-[3.5px] text-right tabular-nums">1</div>
                <div className="px-1 py-0.5 text-[3.5px] text-right tabular-nums">250</div>
                <div className="px-1 py-0.5 text-[3.5px] font-medium text-right tabular-nums">250</div>
              </div>
            </div>

            {/* Totals */}
            <div className="flex justify-end mt-1">
              <div className="w-24 text-[3.5px]">
                <div className="flex justify-between py-0.5 text-slate-500">
                  <span>Subtotal</span><span className="tabular-nums">EUR 1 450</span>
                </div>
                <div className="flex justify-between py-0.5 text-slate-500">
                  <span>Tax</span><span className="tabular-nums">EUR 240</span>
                </div>
                <div className="flex justify-between py-0.5 border-t border-slate-200 font-semibold text-slate-800">
                  <span>Total</span><span className="tabular-nums">EUR 1 690</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

