import { redirect } from "next/navigation";

// Moved inside the Product Team page (owner 2026-11-30); the old address still works.
export default function Redirect() {
  redirect("/projects?view=current-work");
}
