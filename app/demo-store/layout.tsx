import type { ReactNode } from "react";
import { ThemesTabs } from "@/app/_components/shell/ThemesTabs";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <ThemesTabs />
      {children}
    </>
  );
}
