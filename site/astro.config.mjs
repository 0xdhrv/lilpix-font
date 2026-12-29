import { defineConfig } from 'astro/config';

export default defineConfig({
  // The public address: canonical link, share image, sitemap and robots.txt use it.
  // It has to be connected to the `lilpix-feels` Worker as a custom domain.
  site: 'https://lilpix-feels.dhrv.pw',
  // Pages in the bars load on hover, so moving between them starts at once.
  prefetch: true,
});
