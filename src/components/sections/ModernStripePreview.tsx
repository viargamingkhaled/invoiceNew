import React from "react";

interface ModernStripePreviewProps {
  className?: string;
}

export default function ModernStripePreview({ className = "" }: ModernStripePreviewProps) {
  return (
    <div className={`relative ${className}`}>
      {/* Matches InvoiceConsultingA4 design */}
      <div className="w-full h-full bg-white rounded-lg border border-black/5 overflow-hidden flex flex-col">
        <div className="px-2 pt-1.5 pb-1 flex flex-col flex-1 min-h-0">

          {/* 3-col top band: logo | meta | currency */}
          <div className="grid grid-cols-3 gap-1 mb-1.5 flex-shrink-0">
            <div className="w-10 h-3 rounded border border-dashed border-slate-300 bg-slate-100" />
            <div className="grid grid-cols-2 gap-x-1 text-[3px] text-slate-500 tabular-nums">
              <span className="text-slate-400">Invoice №</span><span>VI-2025-001</span>
              <span className="text-slate-400">Date</span><span>2025-01-15</span>
              <span className="text-slate-400">Due</span><span>2025-01-29</span>
            </div>
            <div className="text-right text-[3px] text-slate-500">
              <span className="text-slate-400">Currency</span> · EUR
            </div>
          </div>

          {/* 3 party boxes: From | Bill to | Ship to */}
          <div className="grid grid-cols-3 gap-1 mb-1.5 flex-shrink-0">
            {[
              { label: "From", name: "Ventira Ltd", vat: "GB123456789" },
              { label: "Bill to", name: "Client Co Ltd", vat: "GB987654321" },
              { label: "Ship to", name: "—", vat: "" },
            ].map(({ label, name, vat }) => (
              <div key={label} className="border border-slate-200 rounded px-1 py-0.5 bg-slate-50">
                <div className="text-[3px] text-slate-400 mb-0.5">{label}</div>
                <div className="text-[4px] font-semibold text-slate-800">{name}</div>
                {vat && <div className="text-[3px] text-slate-400">VAT {vat}</div>}
              </div>
            ))}
          </div>

          {/* Wide items table — many columns, the signature of this template */}
          <div className="flex-1 min-h-0">
            <div className="text-[3.5px] font-semibold text-slate-700 mb-0.5">Items</div>
            <div className="rounded border border-slate-200 overflow-hidden">
              {/* Header — 6 cols (simplified from 9 for scale) */}
              <div className="grid grid-cols-[10px_1fr_14px_14px_28px_8px_28px] bg-slate-50 border-b border-slate-200">
                {["#","Description","Qty","Unit","Price","Dis.","Total"].map(h => (
                  <div key={h} className="px-0.5 py-0.5 text-[2.5px] text-slate-500 text-right first:text-left">{h}</div>
                ))}
              </div>
              <div className="grid grid-cols-[10px_1fr_14px_14px_28px_8px_28px] border-t border-slate-100">
                <div className="px-0.5 py-0.5 text-[3px] text-slate-500">1</div>
                <div className="px-0.5 py-0.5 text-[3px] text-slate-700">Design workshop</div>
                <div className="px-0.5 py-0.5 text-[3px] text-right tabular-nums">2</div>
                <div className="px-0.5 py-0.5 text-[3px] text-right">pcs</div>
                <div className="px-0.5 py-0.5 text-[3px] text-right tabular-nums">600</div>
                <div className="px-0.5 py-0.5 text-[3px] text-right">0%</div>
                <div className="px-0.5 py-0.5 text-[3px] font-medium text-right tabular-nums">1 440</div>
              </div>
              <div className="grid grid-cols-[10px_1fr_14px_14px_28px_8px_28px] border-t border-slate-100 bg-slate-50">
                <div className="px-0.5 py-0.5 text-[3px] text-slate-500">2</div>
                <div className="px-0.5 py-0.5 text-[3px] text-slate-700">UI template</div>
                <div className="px-0.5 py-0.5 text-[3px] text-right tabular-nums">1</div>
                <div className="px-0.5 py-0.5 text-[3px] text-right">pcs</div>
                <div className="px-0.5 py-0.5 text-[3px] text-right tabular-nums">250</div>
                <div className="px-0.5 py-0.5 text-[3px] text-right">0%</div>
                <div className="px-0.5 py-0.5 text-[3px] font-medium text-right tabular-nums">250</div>
              </div>
            </div>

            {/* Bottom: notes left + summary box with VAT breakdown right */}
            <div className="flex gap-1 mt-1">
              <div className="flex-1 border border-slate-200 rounded px-1 py-0.5 bg-slate-50">
                <div className="text-[3px] text-slate-400 mb-0.5">Bank & Notes</div>
                <div className="text-[3px] text-slate-600">Payment within 14 days.</div>
              </div>
              <div className="w-28 border border-slate-200 rounded-lg px-1.5 py-1 text-[3.5px]">
                <div className="flex justify-between text-slate-500"><span>Subtotal</span><span className="tabular-nums">1 450</span></div>
                <div className="flex justify-between text-slate-500 mt-0.5"><span>VAT 20%</span><span className="tabular-nums">240</span></div>
                <div className="border-t border-slate-200 mt-0.5 pt-0.5 flex justify-between font-semibold text-slate-800">
                  <span>Grand total</span><span className="tabular-nums">EUR 1 690</span>
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}


