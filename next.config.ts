import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // The semester and branch pages are now steps of the home-page picker.
  // Old links (e.g. shared on WhatsApp) still work. The home page checks the
  // values and ignores invalid ones. Subject pages (/sem/5/it/<subject>)
  // have three parts, so these don't match them. Temporary (307) so browsers
  // don't cache them forever.
  async redirects() {
    return [
      {
        source: "/sem/:sem",
        destination: "/?sem=:sem",
        permanent: false,
      },
      {
        source: "/sem/:sem/:branch",
        destination: "/?sem=:sem&branch=:branch",
        permanent: false,
      },
    ]
  },
}

export default nextConfig
