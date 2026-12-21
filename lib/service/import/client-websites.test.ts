import { describe, expect, it } from "vitest";
import { extractWebsites, normaliseWebsite, topWebsites } from "./client-websites";

describe("client websites", () => {
  it("finds a site and strips punctuation and paths", () => {
    expect(extractWebsites("Client: Dan Staggs, site https://www.Example.com/shop/page?x=1.")).toEqual(["https://example.com"]);
    expect(extractWebsites("see www.mystore.co.uk, thanks")).toEqual(["https://mystore.co.uk"]);
  });
  it("drops Upwork, Google, video-call and social links", () => {
    expect(extractWebsites("https://www.upwork.com/freelancers/~01 https://meet.google.com/abc https://zoom.us/j/1 https://instagram.com/x")).toEqual([]);
    expect(normaliseWebsite("https://store.myshopify.com")).toBeNull();
  });
  it("keeps several sites, one per host, in order", () => {
    expect(extractWebsites("a.com is old: https://a.com/x, new https://b.com and https://c.io/p")).toEqual(["https://a.com", "https://b.com", "https://c.io"]);
  });
  it("ranks by how often each is mentioned and caps the list", () => {
    const texts = ["https://b.com", "https://a.com", "https://a.com/x", "https://c.com", "https://d.com"];
    expect(topWebsites(texts, 3)).toEqual(["https://a.com", "https://b.com", "https://c.com"]);
  });
});
