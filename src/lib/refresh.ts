import "server-only";
import { revalidatePath } from "next/cache";

/** Makes the public site and the admin show the newest data straight away. */
export function refreshSite() {
  revalidatePath("/", "layout");
}
