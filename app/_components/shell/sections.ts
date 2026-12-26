// Which colour a page wears: the name set as data-section on <main>, coloured in app/globals.css.
const SECTIONS: readonly [prefix: string, section: string][] = [
  ["/projects", "product"],
  ["/reviews", "reviews"],
  ["/cost-vs-earning", "earnings"],
  ["/google-ads", "ads"],
  ["/sales", "sales"],
  ["/analytics", "analytics"],
  ["/demo-store", "store"],
  ["/service", "service"],
];

export const sectionFor = (pathname: string): string => SECTIONS.find(([p]) => pathname === p || pathname.startsWith(`${p}/`))?.[1] ?? "themes";
