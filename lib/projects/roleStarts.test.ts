import { describe, expect, it } from "vitest";
import { roleOf, roleStarts } from "./roleStarts";

describe("roleOf", () => {
  it("reads designers, developers and ignores managers", () => {
    expect(roleOf("UI/UX Designer")).toBe("designer");
    expect(roleOf("Senior Shopify Developer")).toBe("developer");
    expect(roleOf("Product Manager")).toBeNull();
    expect(roleOf(null)).toBeNull();
  });
});

describe("roleStarts", () => {
  it("starts each stage at the first report of someone in that role and lists names once", () => {
    const r = roleStarts(
      [
        { name: "Dev A", designation: "Shopify Developer", firstOn: "2026-10-20" },
        { name: "Des B", designation: "UI/UX Designer", firstOn: "2026-10-01" },
        { name: "Des C", designation: "Designer", firstOn: "2026-10-05" },
        { name: "PM", designation: "Product Manager", firstOn: "2026-09-01" },
      ],
      [
        { name: "Des B", designation: "UI/UX Designer" },
        { name: "Dev Z", designation: "Frontend Developer" },
      ]
    );
    expect(r.designStart).toBe("2026-10-01");
    expect(r.developmentStart).toBe("2026-10-20");
    expect(r.designers).toEqual(["Des B", "Des C"]);
    expect(r.developers).toEqual(["Dev A", "Dev Z"]);
  });
  it("has no start before anyone in the role reported", () => {
    expect(roleStarts([], [{ name: "Des B", designation: "Designer" }])).toMatchObject({ designStart: null, developmentStart: null, designers: ["Des B"] });
  });
});
