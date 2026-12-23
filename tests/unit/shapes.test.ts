import { execFileSync } from "node:child_process";
import { openAsBlob, existsSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { ratioLabel, sameShape, shapeOf, formatDuration } from "@/lib/aspect";
import { inkOn } from "@/lib/color";
import { fitHeadline } from "@/lib/headline";
import { placeMasonry } from "@/lib/masonry";
import { readMp4Info } from "@/lib/client/mp4";
import { slugify } from "@/lib/slug";
import { parseVideoLink } from "@/lib/embeds";

beforeAll(() => { if (!existsSync("tests/fixtures/SAMPLE phone clip.mov")) execFileSync("tools/make-samples.sh"); });

describe("shape", () => {
  it("names common and unusual ratios", () => {
    expect([1080 / 1920, 0.8, 1, 16 / 9, 2.39, 9 / 19.5].map(ratioLabel)).toEqual(["9:16", "4:5", "1:1", "16:9", "2.39:1", "1:2.17"]);
    expect([0.5625, 0.8, 1, 1.78].map(shapeOf)).toEqual(["vertical", "vertical", "square", "horizontal"]);
    expect(sameShape(1080 / 1920, 1078 / 1920)).toBe(true);
    expect(sameShape(16 / 9, 9 / 16)).toBe(false);
    expect([59.6, 3661, 5].map(formatDuration)).toEqual(["1:00", "1:01:01", "0:05"]);
  });
});

describe("file header reader", () => {
  it("reads size and length without a player", async () => {
    const v = await readMp4Info(await openAsBlob("tests/fixtures/SAMPLE vertical ad.mp4"));
    expect(v).toMatchObject({ width: 720, height: 1280 });
    expect(v!.duration).toBeCloseTo(6, 0);
  });
  it("turns a phone clip stored sideways the right way up", async () => {
    expect(await readMp4Info(await openAsBlob("tests/fixtures/SAMPLE phone clip.mov"))).toMatchObject({ width: 720, height: 1280 });
  });
  it("returns nothing for files that are not videos", async () => {
    expect(await readMp4Info(new Blob([new Uint8Array(5000)]))).toBeNull();
    expect(await readMp4Info(new Blob(["hello, this is not a video"]))).toBeNull();
  });
});

describe("masonry", () => {
  it("fills left to right first, so featured videos lead", () => {
    expect(placeMasonry([0.5625, 1.778, 1, 0.8], 4).items.map((i) => i.col)).toEqual([0, 1, 2, 3]);
  });
  it("never overlaps cards, whatever the shapes", () => {
    const aspects = Array.from({ length: 60 }, (_, i) => [0.5625, 0.8, 1, 1.778, 2.39][(i * 7) % 5]!);
    for (const n of [2, 3, 4]) {
      const { items, ratio } = placeMasonry(aspects, n);
      const bottom = Array.from({ length: n }, () => ({ ratio: 0, count: 0 }));
      items.forEach((p, i) => {
        expect(p.ratio).toBeCloseTo(bottom[p.col]!.ratio);
        expect(p.count).toBe(bottom[p.col]!.count);
        bottom[p.col] = { ratio: p.ratio + 1 / aspects[i]!, count: p.count + 1 };
      });
      expect(Math.max(...bottom.map((b) => b.ratio))).toBeGreaterThanOrEqual(ratio - 1e-9);
    }
  });
});

describe("headline", () => {
  it("gives short lines wide letters and long lines narrow ones", () => {
    const [a, , c] = fitHeadline("Video ads\nand AI video,\nfirst cut in 24–48 hours");
    expect(a!.stretch).toBeGreaterThan(110);
    expect(c!.stretch).toBeLessThan(75);
  });
  it("copes with anything typed in the admin", () => {
    expect(fitHeadline("   \n ")).toEqual([]);
    for (const t of ["A", "ሰላም ዮሴፍ", "x".repeat(200), "a\n".repeat(20)]) for (const l of fitHeadline(t)) {
      expect(l.size).toBeGreaterThan(0); expect(l.size).toBeLessThanOrEqual(0.24);
    }
  });
});

describe("small helpers", () => {
  it("picks readable text for any accent", () => {
    expect([inkOn("#ffcb05"), inkOn("#ffffff"), inkOn("#0b3d91"), inkOn("#000000")]).toEqual(["#000000", "#000000", "#ffffff", "#ffffff"]);
  });
  it("makes clean links", () => {
    expect([slugify("Café: Yosef's  Ad #1!"), slugify("ሰላም"), slugify("--a--")]).toEqual(["cafe-yosefs-ad-1", "item", "a"]);
  });
  it("understands the links people copy, and nothing else", () => {
    expect(parseVideoLink("https://youtu.be/dQw4w9WgXcQ?si=x")).toMatchObject({ provider: "youtube", id: "dQw4w9WgXcQ", vertical: false });
    expect(parseVideoLink("youtube.com/shorts/dQw4w9WgXcQ")).toMatchObject({ provider: "youtube", vertical: true });
    expect(parseVideoLink("https://m.youtube.com/watch?t=4&v=dQw4w9WgXcQ")).toMatchObject({ id: "dQw4w9WgXcQ" });
    expect(parseVideoLink("https://vimeo.com/76979871/abcdef1234")).toMatchObject({ provider: "vimeo", id: "76979871:abcdef1234" });
    for (const bad of ["", "hello", "https://evil.com/watch?v=dQw4w9WgXcQ", "https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ", "javascript:alert(1)", "https://youtu.be/<script>"]) expect(parseVideoLink(bad)).toBeNull();
  });
});
