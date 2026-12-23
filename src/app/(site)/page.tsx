import { Hero } from "@/components/site/hero";
import { Work } from "@/components/site/work";
import { getBasics } from "@/lib/content";
import { getCategories, getPublishedVideos } from "@/lib/videos";

export const revalidate = 300;

export default async function Home() {
  const [basics, videos, categories] = await Promise.all([getBasics(), getPublishedVideos(), getCategories()]);
  return (
    <>
      <Hero headline={basics.headline} intro={basics.intro} availability="Available for work" workButton={basics.workButton}
        hireButton={basics.hireButton} hireHref="#contact" reelLabel="Play showreel" video="/hero/loop.mp4" poster="/hero/loop.webp"
        stats={[{ value: "24–48 h", label: "First draft" }, { value: "7", label: "Projects on Upwork" }, { value: "100%", label: "Job success" }, { value: "5.0", label: "Average rating" }]} />
      <section id="work" className="shell pt-20" aria-labelledby="work-title">
        <Work
          videos={videos}
          categories={categories.map(({ name, slug }) => ({ name, slug }))}
          text={{ heading: basics.workHeading, search: basics.searchLabel, empty: basics.emptyWork, noMatches: basics.noMatches }}
        />
      </section>
    </>
  );
}
