import type { CSSProperties } from "react";
import { fitHeadline } from "@/lib/headline";

export function Headline({ text, as: Tag = "h1" }: { text: string; as?: "h1" | "p" }) {
  return (
    <Tag className="headline">
      {fitHeadline(text).map((l, i) => (
        <span key={i} style={{ "--size": l.size, "--stretch": l.stretch, "--tracking": `${l.tracking}em` } as CSSProperties}>{l.text} </span>
      ))}
    </Tag>
  );
}
