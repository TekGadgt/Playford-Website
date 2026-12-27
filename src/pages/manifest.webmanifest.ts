export const GET = () =>
  new Response(
    JSON.stringify(
      {
        name: "Playford",
        short_name: "Playford",
        description: "Open-source music notation software in Rust.",
        start_url: "/",
        display: "browser",
        background_color: "#F3EEE2",
        theme_color: "#F3EEE2",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
        ],
      },
      null,
      2,
    ),
    { headers: { "Content-Type": "application/manifest+json" } },
  );
