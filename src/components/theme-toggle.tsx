"use client";
import { Moon, Sun } from "./icons";

export function ThemeToggle() {
  const flip = () => {
    const root = document.documentElement;
    const next = root.dataset.theme === "light" ? "dark" : "light";
    root.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch { /* private browsing: lasts until the tab closes */ }
  };
  return (
    <button type="button" onClick={flip} className="btn btn-icon border-transparent" aria-label="Switch between dark and light">
      <Sun className="[[data-theme=light]_&]:hidden" />
      <Moon className="hidden [[data-theme=light]_&]:block" />
    </button>
  );
}
