"use client";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** Renders AI output. Links open in a new tab; raw HTML is not rendered. */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="space-y-3 text-sm leading-relaxed text-stone-800 [&_a]:text-stone-900 [&_a]:underline [&_h1]:text-lg [&_h1]:font-bold [&_h2]:mt-5 [&_h2]:text-base [&_h2]:font-semibold [&_h3]:mt-4 [&_h3]:font-semibold [&_li]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_table]:w-full [&_table]:text-left [&_td]:border-t [&_td]:border-stone-100 [&_td]:py-1.5 [&_td]:pr-3 [&_th]:pb-1 [&_th]:pr-3 [&_th]:text-xs [&_th]:uppercase [&_th]:text-stone-500 [&_ul]:list-disc [&_ul]:pl-5">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ a: (p) => <a {...p} target="_blank" rel="noreferrer" /> }}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
