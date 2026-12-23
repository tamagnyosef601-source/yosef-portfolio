import { Headline } from "@/components/site/headline";
import { Work } from "@/components/site/work";
import { getBasics } from "@/lib/content";
import { getCategories, getPublishedVideos } from "@/lib/videos";

export const revalidate = 300;

export default async function Home() {
  const [basics, videos, categories] = await Promise.all([getBasics(), getPublishedVideos(), getCategories()]);
  return (
    <>
      <section className="shell pb-14 pt-6 sm:pb-20 sm:pt-10"><div className="measure">
        <Headline text={basics.headline} />
        <div className="mt-7 flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
          {basics.intro && <p className="max-w-[46ch] text-lg text-soft sm:text-xl sm:leading-normal">{basics.intro}</p>}
          <div className="flex flex-wrap gap-3">
            {basics.workButton && <a href="#work" className="btn btn-main min-h-12 px-6">{basics.workButton}</a>}
            {basics.email && basics.hireButton && <a href={`mailto:${basics.email}`} className="btn min-h-12 px-6">{basics.hireButton}</a>}
          </div>
        </div>
      </div></section>
      <section id="work" className="shell" aria-labelledby="work-title">
        <Work
          videos={videos}
          categories={categories.map(({ name, slug }) => ({ name, slug }))}
          text={{ heading: basics.workHeading, search: basics.searchLabel, empty: basics.emptyWork, noMatches: basics.noMatches }}
        />
      </section>
    </>
  );
}
