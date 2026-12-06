import Image from "@/components/site-image";
import { ExternalLink, Images, Play } from "lucide-react";
import type { InstagramPost } from "@/lib/instagram-posts";

const dateFormat = new Intl.DateTimeFormat("es-CL", {
  day: "numeric", month: "short", year: "numeric", timeZone: "America/Santiago",
});

export function InstagramFeed({ posts }: { posts: InstagramPost[] }) {
  // On desktop, the heading and cards occupy separate rows of SocialSection's grid.
  // All three cards share the text panel's row, so both their top and bottom align.
  return (
    <div className="min-w-0 lg:contents">
      <p className="mb-3 text-xs font-bold text-muted-foreground lg:col-start-2 lg:row-start-1 lg:mb-0">Últimas publicaciones · @posada.delhechicero</p>
      <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-3 lg:col-start-2 lg:row-start-2 lg:auto-rows-fr">
        {posts.map(post => (
          <a key={post.id} href={post.permalink} target="_blank" rel="noopener noreferrer" className="group flex min-w-0 flex-col overflow-hidden rounded-[1.25rem] border border-border bg-card transition hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring" aria-label={`Ver publicación en Instagram: ${post.caption.slice(0, 100) || dateFormat.format(new Date(post.timestamp))}`}>
            <div className="relative aspect-[4/5] overflow-hidden bg-muted lg:shrink-0">
              {post.imageUrl ? <Image src={post.imageUrl} alt={post.caption.slice(0, 180) || "Publicación de La Posada del Hechicero"} fill unoptimized className="object-cover transition duration-500 group-hover:scale-[1.03]" sizes="(max-width: 639px) 100vw, (max-width: 1023px) 33vw, 24vw" /> : <span className="absolute inset-0 grid place-items-center text-sm">Ver en Instagram</span>}
              {post.type !== "IMAGE" && <span className="absolute right-3 top-3 rounded-full bg-black/60 p-2 text-white">{post.type === "VIDEO" ? <Play className="size-4" aria-label="Video" /> : <Images className="size-4" aria-label="Varias imágenes" />}</span>}
            </div>
            <div className="flex flex-1 flex-col p-4">
              <p className="mb-4 line-clamp-3 break-words text-sm leading-6 lg:line-clamp-6">{post.caption || "Ver publicación en Instagram"}</p>
              <div className="mt-auto flex items-center justify-between gap-2 text-xs text-muted-foreground lg:border-t lg:border-border lg:pt-3">
                <time dateTime={post.timestamp}>{dateFormat.format(new Date(post.timestamp))}</time>
                <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
              </div>
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
