import { InstagramThumbnail } from "@/components/instagram-thumbnail";
import { ExternalLink, Images, Play } from "lucide-react";
import type { InstagramPost } from "@/lib/instagram-posts";

const dateFormat = new Intl.DateTimeFormat("es-CL", {
  day: "numeric", month: "short", year: "numeric", timeZone: "America/Santiago",
});

export function InstagramFeed({ posts }: { posts: InstagramPost[] }) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        {posts.map(post => (
          <a key={post.id} href={post.permalink} target="_blank" rel="noopener noreferrer" className="group grid min-w-0 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:flex sm:flex-col" aria-label={`Ver publicación en Instagram: ${post.caption.slice(0, 100) || dateFormat.format(new Date(post.timestamp))} (abre en otra pestaña)`}>
            <div className="relative aspect-square overflow-hidden bg-muted sm:shrink-0">
              <InstagramThumbnail key={post.imageUrl ?? post.id} src={post.imageUrl} alt={post.caption.slice(0, 180) || "Publicación de La Posada del Hechicero"} />
              {post.type !== "IMAGE" && <span className="absolute right-3 top-3 rounded-full bg-black/60 p-2 text-white">{post.type === "VIDEO" ? <Play className="size-4" aria-label="Video" /> : <Images className="size-4" aria-label="Varias imágenes" />}</span>}
            </div>
            <div className="flex min-w-0 flex-1 flex-col p-3 sm:p-4">
              <p className="mb-2 line-clamp-3 break-words text-sm leading-5 sm:mb-3 sm:leading-6">{post.caption || "Ver publicación en Instagram"}</p>
              <div className="mt-auto flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <time dateTime={post.timestamp}>{dateFormat.format(new Date(post.timestamp))}</time>
                <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
              </div>
            </div>
          </a>
        ))}
    </div>
  );
}
