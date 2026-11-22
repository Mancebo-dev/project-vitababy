import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};
export const contentType = "image/png";

export default async function AppleIcon() {
  const logoBuffer = await readFile(
    path.join(process.cwd(), "public/assets/logo-vita-baby.png"),
  );
  const logoDataUri = `data:image/png;base64,${logoBuffer.toString("base64")}`;

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#fbf9f5",
        borderRadius: "32px",
        border: "2px solid #e4e2de",
        padding: "14px",
      }}
    >
      {/* biome-ignore lint/performance/noImgElement: ImageResponse requires native img */}
      <img
        src={logoDataUri}
        alt="Vita Baby"
        width={148}
        height={37}
        style={{ objectFit: "contain" }}
      />
    </div>,
    {
      ...size,
    },
  );
}
