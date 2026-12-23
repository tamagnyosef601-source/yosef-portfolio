import Link from "next/link";
import { Headline } from "@/components/site/headline";

export default function NotFound() {
  return (
    <div className="shell max-w-4xl py-16">
      <Headline text={"This page\nis not in the edit"} />
      <p className="mt-6 text-lg text-soft">The link may be old, or the video may have been taken down.</p>
      <Link href="/#work" className="btn btn-main mt-6">See all videos</Link>
    </div>
  );
}
