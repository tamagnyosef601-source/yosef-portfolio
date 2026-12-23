import { notFound } from "next/navigation";

// Sends unknown addresses to the designed 404 page, with the site's menu around it.
export default function Missing() { notFound(); }
