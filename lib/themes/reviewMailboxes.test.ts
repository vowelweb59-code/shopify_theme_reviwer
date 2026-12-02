import { describe, expect, it } from "vitest";
import { mailboxByKey, mailboxForTheme } from "./reviewMailboxes";

describe("mailboxForTheme", () => {
  it("maps the themes of the two managed mailboxes", () => {
    expect(mailboxForTheme("Gravity")?.key).toBe("themeshopy");
    expect(mailboxForTheme(" soft ")?.key).toBe("themeshopy");
    expect(mailboxForTheme("Nexus")?.key).toBe("sams");
  });
  it("has no mailbox for themes managed by someone else", () => {
    for (const t of ["Noble", "Zeal", "Adorn", "Flaunt", "Dynamic", "Renovate", "Voltix"]) expect(mailboxForTheme(t)).toBeNull();
    expect(mailboxByKey("nope")).toBeNull();
  });
});
