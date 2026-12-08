import Link from "next/link";
import { richText } from "@/lib/legal";

// Renders plain text with optional [label](href) links.
export function RichText({ value }: { value: string }) {
  return richText(value).map((segment, index) => {
    if (!segment.href) return <span key={index}>{segment.text}</span>;
    const className = "font-bold text-link underline-offset-4 hover:underline";
    if (segment.href.startsWith("/")) return <Link key={index} href={segment.href} className={className}>{segment.text}</Link>;
    const external = segment.href.startsWith("http");
    return (
      <a key={index} href={segment.href} className={className} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
        {segment.text}{external && <span className="sr-only"> (abre en otra pestaña)</span>}
      </a>
    );
  });
}
