import Link from "next/link";
export default function NotFound() {
  return <><h1 className="text-3xl">This video no longer exists</h1><p className="mt-3 text-soft">It may have been deleted in another tab.</p><Link href="/admin/videos" className="btn mt-6">All videos</Link></>;
}
