import React from "react";

interface CompactFitPreviewProps {
  className?: string;
}

export default function CompactFitPreview({ className = "" }: CompactFitPreviewProps) {
  return (
    <div className={`relative ${className}`}>
      {/* Matches InvoiceITServicesA4 design */}
      <div className="w-full h-full bg-white rounded-lg border border-black/5 overflow-hidden flex flex-col">
        <div className="px-2 pt-1.5 pb-1 flex flex-col flex-1 min-h-0">

          {/* Header: INVOICE left, logo placeholder right */}
          <div className="flex items-start justify-between mb-1 flex-shrink-0">
            <div>
              <div className="text-[6px] font-semibold text-slate-800">INVOICE</div>
              <div className="grid grid-cols-2 gap-x-2 text-[3px] text-slate-500 tabular-nums mt-0.5">
                <span>№</span><span>VI-2025-001</span>
                <span>Date</span><span>2025-01-15</span>
                <span>Due</span><span>2025-01-29</span>
              </div>
            </div>
            <div className="w-10 h-3 rounded border border-dashed border-slate-300 bg-slate-100 flex-shrink-0" />
          </div>

          {/* From / Bill to — solid border, bg-slate-50 */}
          <div className="flex gap-1 mb-1.5 flex-shrink-0">
            <div className="flex-1 border border-slate-200 rounded px-1 py-0.5 bg-slate-50">
              <div className="text-[3px] text-slate-400 mb-0.5">From</div>
              <div className="text-[4px] font-semibold text-slate-800">Ventira Ltd</div>
              <div className="text-[3px] text-slate-400">VAT GB123456789</div>
            </div>
            <div className="flex-1 border border-slate-200 rounded px-1 py-0.5 bg-slate-50">
              <div className="text-[3px] text-slate-400 mb-0.5">Bill to</div>
              <div className="text-[4px] font-semibold text-slate-800">Client Co Ltd</div>
              <div className="text-[3px] text-slate-400">VAT GB987654321</div>
            </div>
          </div>

          {/* Items table — solid border, grey header */}
          <div className="flex-1 min-h-0">
            <div className="text-[3.5px] font-semibold text-slate-700 mb-0.5">Items</div>
            <div className="rounded border border-slate-200 overflow-hidden">
              <div className="grid grid-cols-[1fr_14px_28px_14px_28px] bg-slate-50 border-b border-slate-200">
                <div className="px-1 py-0.5 text-[3px] text-slate-500">Description</div>
                <div className="px-1 py-0.5 text-[3px] text-slate-500 text-right">Qty</div>
                <div className="px-1 py-0.5 text-[3px] text-slate-500 text-right">Unit</div>
                <div className="px-1 py-0.5 text-[3px] text-slate-500 text-right">Tax</div>
                <div className="px-1 py-0.5 text-[3px] text-slate-500 text-right">Total</div>
              </div>
              <div className="grid grid-cols-[1fr_14px_28px_14px_28px] border-t border-slate-100">
                <div className="px-1 py-0.5 text-[3.5px] text-slate-700">Design workshop</div>
                <div className="px-1 py-0.5 text-[3.5px] text-right tabular-nums">2</div>
                <div className="px-1 py-0.5 text-[3.5px] text-right tabular-nums">600</div>
                <div className="px-1 py-0.5 text-[3.5px] text-right tabular-nums">20%</div>
                <div className="px-1 py-0.5 text-[3.5px] font-medium text-right tabular-nums">1 440</div>
              </div>
              <div className="grid grid-cols-[1fr_14px_28px_14px_28px] border-t border-slate-100">
                <div className="px-1 py-0.5 text-[3.5px] text-slate-700">UI template</div>
                <div className="px-1 py-0.5 text-[3.5px] text-right tabular-nums">1</div>
                <div className="px-1 py-0.5 text-[3.5px] text-right tabular-nums">250</div>
                <div className="px-1 py-0.5 text-[3.5px] text-right tabular-nums">0%</div>
                <div className="px-1 py-0.5 text-[3.5px] font-medium text-right tabular-nums">250</div>
              </div>
            </div>

            {/* Invoice summary box — rounded border, right-aligned */}
            <div className="flex justify-end mt-1">
              <div className="border border-slate-200 rounded-lg px-1.5 py-1 w-28 text-[3.5px]">
                <div className="text-[3px] font-semibold text-slate-700 mb-0.5">Invoice summary</div>
                <div className="flex justify-between text-slate-500"><span>Subtotal</span><span className="tabular-nums">EUR 1 450</span></div>
                <div className="flex justify-between text-slate-500"><span>Tax</span><span className="tabular-nums">EUR 240</span></div>
                <div className="border-t border-slate-200 mt-0.5 pt-0.5 flex justify-between font-semibold text-slate-800">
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


