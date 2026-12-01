import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Logo de Posada del Hechicero";
export const size = { width: 600, height: 600 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  const logo = await readFile(join(process.cwd(), "public/images/logo.png"));

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        alignItems: "center",
        justifyContent: "center",
        background: "#1b1025",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse embeds the PNG directly. */}
      <img src={`data:image/png;base64,${logo.toString("base64")}`} alt={alt} width={400} height={356} />
    </div>,
    size,
  );
}
