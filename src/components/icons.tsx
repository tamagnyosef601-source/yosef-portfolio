import type { SVGProps } from "react";

const Icon = ({ children, ...props }: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{children}</svg>
);
type P = SVGProps<SVGSVGElement>;
export const Play = (p: P) => <Icon {...p}><path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none" /></Icon>;
export const Pause = (p: P) => <Icon {...p}><path d="M8 5v14M16 5v14" strokeWidth="3.5" strokeLinecap="butt" /></Icon>;
export const Search = (p: P) => <Icon {...p}><circle cx="10.5" cy="10.5" r="6.5" /><path d="m20 20-4.8-4.8" /></Icon>;
export const Menu = (p: P) => <Icon {...p}><path d="M3.5 8h17M3.5 16h17" /></Icon>;
export const Close = (p: P) => <Icon {...p}><path d="M5 5l14 14M19 5 5 19" /></Icon>;
export const Sun = (p: P) => <Icon {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" /></Icon>;
export const Moon = (p: P) => <Icon {...p}><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" /></Icon>;
export const Back = (p: P) => <Icon {...p}><path d="M19 12H5M11 6l-6 6 6 6" /></Icon>;
export const Upload = (p: P) => <Icon {...p}><path d="M12 16V4M6.5 9.5 12 4l5.5 5.5M4 20h16" /></Icon>;
export const Link = (p: P) => <Icon {...p}><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3A4.5 4.5 0 0 0 13 4.6l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3A4.5 4.5 0 0 0 11 19.4l1-1" /></Icon>;
export const Grip = (p: P) => <Icon {...p}><path d="M5 9h14M5 15h14" /></Icon>;
export const Star = ({ filled, ...p }: P & { filled?: boolean }) => <Icon {...p}><path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.700l5.9-.8z" fill={filled ? "currentColor" : "none"} /></Icon>;
export const Eye = (p: P) => <Icon {...p}><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z" /><circle cx="12" cy="12" r="2.800" /></Icon>;
export const EyeOff = (p: P) => <Icon {...p}><path d="M4 4l16 16M9.800 5.800A9 9 0 0 1 12 5.500c6 0 9.500 6.500 9.500 6.500a17 17 0 0 1-2.900 3.600M6 7.600A16.500 16.500 0 0 0 2.500 12S6 18.500 12 18.500a9 9 0 0 0 3.600-.8" /></Icon>;
export const Copy = (p: P) => <Icon {...p}><rect x="8.500" y="8.500" width="12" height="12" rx="2" /><path d="M15.500 5V3.500h-12v12H5" /></Icon>;
export const Trash = (p: P) => <Icon {...p}><path d="M4 6.500h16M9 6.500V4h6v2.500M6 6.500 7 20h10l1-13.500M10 10.500v6M14 10.500v6" /></Icon>;
export const Pencil = (p: P) => <Icon {...p}><path d="M4 20l1-4.500L16.500 4 20 7.500 8.500 19z" /></Icon>;
export const External = (p: P) => <Icon {...p}><path d="M13 4h7v7M20 4l-9 9M18 14v6H4V6h6" /></Icon>;
export const Refresh = (p: P) => <Icon {...p}><path d="M20 11a8 8 0 0 0-14.500-4L3.500 9M3.500 4v5h5M4 13a8 8 0 0 0 14.500 4l2-2M20.500 20v-5h-5" /></Icon>;

/** The filter icons are the real shapes, drawn to scale. */
export const Frame = ({ shape }: { shape: "vertical" | "square" | "horizontal" }) => {
  const [w, h] = shape === "vertical" ? [9, 16] : shape === "square" ? [13, 13] : [18, 10.1];
  return <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><rect x={(20 - w) / 2} y={(20 - h) / 2} width={w} height={h} fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>;
};
