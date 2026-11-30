import { redirect } from "next/navigation";

// Deadlines moved inside the Projects tab (owner 2026-11-30); the old address still works.
export default function DeadlinesRedirect() {
  redirect("/projects?view=deadlines");
}
