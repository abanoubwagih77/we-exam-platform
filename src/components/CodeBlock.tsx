interface CodeBlockProps {
  code: string
  className?: string
}

export function CodeBlock({ code, className = '' }: CodeBlockProps) {
  if (!code.trim()) return null

  return (
    <div
      className={`overflow-hidden rounded-xl border border-slate-800 bg-slate-950 shadow-inner ${className}`}
      dir="ltr"
    >
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-4 py-2">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
        </div>
        <span className="font-code text-[11px] font-medium uppercase tracking-wider text-slate-400">
          Code Snippet
        </span>
      </div>
      <pre className="font-code overflow-x-auto p-4 text-sm leading-relaxed text-emerald-100 sm:text-[15px]">
        <code>{code}</code>
      </pre>
    </div>
  )
}
