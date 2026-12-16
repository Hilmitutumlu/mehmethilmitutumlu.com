import { RenderPlugin } from "@11ty/eleventy";

export default function (eleventyConfig) {
  eleventyConfig.addPlugin(RenderPlugin);
  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
  eleventyConfig.addPassthroughCopy({ "src/guzergah": "guzergah" });
  eleventyConfig.ignores.add("src/guzergah/**");
  eleventyConfig.addPassthroughCopy({ "src/foto-harita": "foto-harita" });
  eleventyConfig.ignores.add("src/foto-harita/**");
  eleventyConfig.addPassthroughCopy({ "src/yapi-maliyet": "yapi-maliyet" });
  eleventyConfig.ignores.add("src/yapi-maliyet/**");
  eleventyConfig.addPassthroughCopy({ "src/metraj": "metraj" });
  eleventyConfig.ignores.add("src/metraj/**");
  eleventyConfig.addPassthroughCopy({ "src/CNAME": "CNAME" });
  eleventyConfig.addPassthroughCopy({ "src/favicon.svg": "favicon.svg" });
  eleventyConfig.addPassthroughCopy({ "src/robots.txt": "robots.txt" });

  // Yazılar: src/yazilar/*.md, yeniden eskiye
  // Önbellek kırıcı: her derlemede değişen sürüm etiketi
  eleventyConfig.addGlobalData("surum", () => Date.now().toString(36));

  eleventyConfig.addCollection("yazilar", (api) =>
    api.getFilteredByGlob("src/yazilar/*.md")
      .filter((p) => !p.data.taslak)
      .sort((a, b) => b.date - a.date)
  );

  const trDate = new Intl.DateTimeFormat("tr-TR", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Istanbul",
  });
  eleventyConfig.addFilter("trTarih", (d) => trDate.format(new Date(d)));
  eleventyConfig.addFilter("isoTarih", (d) => new Date(d).toISOString().slice(0, 10));
  eleventyConfig.addFilter("ilk", (arr, n) => (arr || []).slice(0, n));
  eleventyConfig.addFilter("ozet", (html, n = 180) => {
    const t = String(html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, "") + "…" : t;
  });

  return {
    dir: { input: "src", output: "_site", includes: "_includes", data: "_data" },
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
  };
}
