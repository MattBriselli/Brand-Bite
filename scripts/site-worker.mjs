export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isProductionHost =
      url.hostname === "eatbrandbite.com" || url.hostname === "www.eatbrandbite.com";
    const forwardedProto = request.headers.get("x-forwarded-proto");
    const isHttps = url.protocol === "https:" && (!forwardedProto || forwardedProto === "https");

    if (isProductionHost && (url.hostname === "www.eatbrandbite.com" || !isHttps)) {
      url.protocol = "https:";
      url.hostname = "eatbrandbite.com";
      return Response.redirect(url.toString(), 301);
    }

    // Redirect legacy / alias slugs to canonical pages
    const normalizedPath = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;
    if (normalizedPath === "/brands/churchs-texas-chicken") {
      url.pathname = "/brands/churchs-chicken";
      return Response.redirect(url.toString(), 301);
    }
    if (
      normalizedPath === "/reviews/sales-wave-2026-12-04" ||
      normalizedPath === "/reviews/sales-wave-2026-12-06"
    ) {
      url.pathname = "/reviews/sales-wave-2026-12-18";
      return Response.redirect(url.toString(), 301);
    }
    if (normalizedPath === "/reviews/christmas-2026-grocery-snack-roundup") {
      url.pathname = "/reviews/2026-holiday-fast-food-and-snack-drops";
      return Response.redirect(url.toString(), 301);
    }
    if (normalizedPath === "/reviews/ben-and-jerrys-razz-up-limited-batch-review-2026") {
      url.pathname = "/reviews/ben-and-jerrys-razz-up-crackling-fudge-ice-cream-2026";
      return Response.redirect(url.toString(), 301);
    }
    if (normalizedPath === "/reviews/starbucks-rewards-redeem-stars-jan-2027-2027-01-01") {
      url.pathname = "/brands/starbucks";
      return Response.redirect(url.toString(), 302);
    }

    const assetResponse = await env.ASSETS.fetch(request);

    // Gracefully redirect aged-out daily trend roundups (e.g. /reviews/sales-wave-YYYY-MM-DD)
    // to /reviews instead of dead-ending on a 404, while live roundups still return 200 above.
    if (
      assetResponse.status === 404 &&
      /^\/reviews\/(?:sales-wave|category-blitz-[a-z0-9-]+)-\d{4}-\d{2}-\d{2}$/.test(normalizedPath)
    ) {
      const fallbackUrl = new URL("/reviews", url.origin);
      return Response.redirect(fallbackUrl.toString(), 302);
    }

    const headers = new Headers(assetResponse.headers);

    // Baseline security headers for all responses
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    headers.set("X-Frame-Options", "SAMEORIGIN");
    headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    if (isProductionHost) {
      headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }

    // Never edge-cache 4xx/5xx errors so newly published articles and redirect fixes take effect immediately
    if (assetResponse.status >= 400) {
      headers.set("Cache-Control", "no-store");
    } else if (url.pathname.startsWith("/_next/static/")) {
      if (assetResponse.status === 200) {
        headers.set("Cache-Control", "public, max-age=31536000, immutable");
      } else {
        headers.set("Cache-Control", "no-store");
      }
    } else if (
      url.pathname === "/llms.txt" ||
      url.pathname === "/llms-full.txt" ||
      url.pathname === "/feed.json" ||
      url.pathname === "/polls.json" ||
      url.pathname === "/rss.xml" ||
      url.pathname === "/live.xml" ||
      url.pathname === "/sitemap.xml"
    ) {
      headers.set("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
    }

    // Serve llms.txt & llms-full.txt with explicit Markdown MIME type per llms.txt spec
    if (url.pathname === "/llms.txt" || url.pathname === "/llms-full.txt") {
      headers.set("Content-Type", "text/markdown; charset=utf-8");
    }

    // Advertise machine-readable AI/agent & JSON feeds via RFC 8288 Link headers on HTML responses
    const contentType = headers.get("Content-Type") || "";
    if (contentType.includes("text/html")) {
      headers.append(
        "Link",
        '<https://eatbrandbite.com/llms.txt>; rel="alternate"; type="text/markdown", <https://eatbrandbite.com/feed.json>; rel="alternate"; type="application/feed+json"'
      );
    }

    return new Response(assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers,
    });
  },
};
