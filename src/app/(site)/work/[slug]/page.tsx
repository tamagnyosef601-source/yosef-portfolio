import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Back } from "@/components/icons";
import { Player } from "@/components/site/player";
import { formatDuration } from "@/lib/aspect";
import { getBasics } from "@/lib/content";
import { getPublishedVideo } from "@/lib/videos";

export const revalidate = 300;
export const generateStaticParams = () => [];
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const video = await getPublishedVideo((await params).slug);
  if (!video) return {};
  const description = video.description.slice(0, 160) || (await getBasics()).seoDescription;
  return {
    title: video.title,
    description,
    alternates: { canonical: `/work/${video.slug}` },
    openGraph: { title: video.title, description, images: video.picture ? [{ url: video.picture.src }] : undefined },
  };
}

export default async function VideoPage({ params }: Props) {
  const video = await getPublishedVideo((await params).slug);
  if (!video) notFound();
  const beside = video.shape !== "horizontal"; // tall and square videos leave room for text next to them
  return (
    <article className="shell pt-2">
      <Link href="/#work" className="btn mb-3 -ml-3 border-transparent px-3"><Back />All work</Link>
      <div className={beside ? "grid gap-8 md:grid-cols-[auto_minmax(16rem,1fr)] md:gap-14" : "grid gap-8"}>
        <div className={beside ? "min-w-0 md:w-[min(48vw,calc((100svh-9rem)*var(--a)))]" : ""} style={{ "--a": video.aspect } as React.CSSProperties}>
          <Player source={video.source} aspect={video.aspect} title={video.title} picture={video.picture} />
        </div>
        <div className="max-w-[60ch]">
          <h1 className="text-3xl sm:text-5xl">{video.title}</h1>
          <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-3">
            {video.categoryNames.length > 0 && <div><dt className="text-sm text-soft">Type</dt><dd className="font-semibold">{video.categoryNames.join(", ")}</dd></div>}
            {video.duration ? <div><dt className="text-sm text-soft">Length</dt><dd className="font-semibold tabular-nums">{formatDuration(video.duration)}</dd></div> : null}
          </dl>
          {video.description && <p className="mt-6 whitespace-pre-line text-lg">{video.description}</p>}
        </div>
      </div>
    </article>
  );
}
