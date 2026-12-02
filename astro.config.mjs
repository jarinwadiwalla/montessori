import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import guruAssetVersions from './scripts/version-guru-assets.mjs';

export default defineConfig({
  site: 'https://montessoriforadolescents.com',
  output: 'static',
  integrations: [
    // Fresh Guru code right after every deploy (see the file for why).
    guruAssetVersions(),
    sitemap({
      // Keep purchase-confirmation, paid-recording, and members-only pages
      // out of search results.
      //
      // Everything under /collective/ is members-only EXCEPT the landing and
      // guidelines pages, which are public and worth ranking. Written as an
      // allow-list so a new page added in there is private by default.
      filter: (page) => {
        if (page.includes('/webinars/thank-you')) return false;
        if (page.endsWith('/watch/')) return false;

        const collective = page.match(/\/collective\/(.*)$/);
        if (collective) {
          const rest = collective[1];
          return rest === '' || rest === 'guidelines/';
        }
        return true;
      },
    }),
  ],
  redirects: {
    // /support/ became /guidance/ when the homepage tiers were renamed.
    // These two pointed at it and would now land on nothing.
    '/about/': '/guidance/',
    '/consulting/': '/guidance/',
    '/support/': '/guidance/',
    '/partners/': '/our-team/',
    // The old consulting overview; the Partnership page replaced it.
    '/resources/work-together/': '/partnership/',
    // The Whole Human page became the "what is this" explainer. Both its
    // old address and the one that already redirected to it move together.
    '/whole-human/': '/what-is-montessori-for-adolescents/',
    '/whole-person/': '/what-is-montessori-for-adolescents/',
  },
  build: {
    assets: '_assets',
  },
});
