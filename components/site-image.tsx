"use client";

import Image, { type ImageProps } from "next/image";
import { isOptimizableImageKitSource } from "@/lib/imagekit-loader";

/** ImageKit originals use the configured loader; everything else is served directly. */
export default function SiteImage({ src, alt, unoptimized, ...props }: Omit<ImageProps, "loader">) {
  return <Image {...props} src={src} alt={alt} unoptimized={unoptimized || !isOptimizableImageKitSource(src)} />;
}
