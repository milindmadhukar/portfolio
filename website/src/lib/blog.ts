import { parseCustomDate, getWordCount, formatTimeAgo } from './date';
import { processExcalidrawImage, extractBannerFilename } from './excalidraw';
import type { ImageMetadata } from 'astro';

export interface BlogPost {
    url: string;
    slug: string;
    title: string;
    description: string;
    date: Date;
    tags: string[];
    cover: any;
    coverLight: any;
    coverDark: any;
    isExcalidrawCover: boolean;
    draft: boolean;
    /** Dated in the future. See `isScheduled`. */
    scheduled: boolean;
    wordCount: number;
    /** The post body, frontmatter stripped. Astro's own prop of the same name
     *  is a function; this is already called. */
    rawContent: string;
    frontmatter?: any;
}

/**
 * A post whose `date` has not arrived yet. Like a draft, it is reachable at its
 * URL but left out of every listing (the blog index, RSS, sitemap, llms.txt,
 * the terminal and SSH surfaces) in production; dev lists it with a badge.
 *
 * It is compared against the clock on every call, and every page that lists
 * posts renders per request (`output: 'server'`), so a scheduled post appears
 * on its own once its date passes: no rebuild, no redeploy. `parseCustomDate`
 * reads the frontmatter as IST, and the comparison is between instants, so the
 * server's timezone does not matter.
 */
export const isScheduled = (date: Date, now: Date = new Date()) =>
    date.getTime() > now.getTime();

export function getBlogPosts() {
    const allPosts = import.meta.glob('../pages/blog/**/index.md', { eager: true });
    const images = import.meta.glob<{ default: ImageMetadata }>('../pages/blog/**/_assets/**/*.{png,jpg,jpeg,gif,webp,svg}', { eager: true });

    const blogPosts: any[] = Object.entries(allPosts).map(([path, module]: [string, any]) => {
        const pathParts = path.split('/');
        const slug = pathParts[pathParts.length - 2];

        return {
            ...module,
            url: `/blog/${slug}/`,
            slug,
        };
    });

    const isDevelopment = import.meta.env.DEV;

    const publishedPosts = blogPosts.filter((post) => {
        const { slug } = post;

        if (slug && (slug.startsWith('_') || slug.startsWith('.'))) {
            return false;
        }

        if (!isDevelopment && post.frontmatter?.draft === true) {
            return false;
        }

        if (!isDevelopment && post.frontmatter?.date && isScheduled(parseCustomDate(post.frontmatter.date))) {
            return false;
        }

        return true;
    });

    const posts = publishedPosts.map((post) => {
        const frontmatter = post.frontmatter || {};
        const { slug } = post;

        const rawContent = post.rawContent ? post.rawContent() : '';
        const wordCount = getWordCount(rawContent);

        let bannerImage: any = null;
        let bannerLightImage: any = null;
        let bannerDarkImage: any = null;
        let isExcalidrawBanner = false;

        if (frontmatter.banner) {
            const bannerFilename = extractBannerFilename(frontmatter.banner);

            if (bannerFilename.startsWith('http://') || bannerFilename.startsWith('https://')) {
                bannerImage = bannerFilename;
            } else {
                const excalidrawResult = processExcalidrawImage(bannerFilename, images, slug);

                if (excalidrawResult.isExcalidraw) {
                    isExcalidrawBanner = true;
                    bannerLightImage = excalidrawResult.lightImage;
                    bannerDarkImage = excalidrawResult.darkImage;
                    bannerImage = excalidrawResult.fallbackImage;
                } else {
                    // Handle relative path from lib logic
                    // images keys are like "../pages/blog/slug/_assets/image.png"
                    // bannerFilename is like "image.png" or "./image.png"

                    const cleanBannerFilename = bannerFilename.startsWith('./') ? bannerFilename.slice(2) : bannerFilename;
                    const bannerPath = `../pages/blog/${slug}/_assets/${cleanBannerFilename}`;

                    const localImage = images[bannerPath];
                    if (localImage) {
                        bannerImage = localImage.default;
                    }
                }
            }
        }

        const date = frontmatter.date ? parseCustomDate(frontmatter.date) : new Date();

        return {
            url: post.url,
            slug,
            title: frontmatter.title || 'Untitled',
            description: frontmatter.description || '',
            date,
            tags: (frontmatter.tags || []) as string[],
            cover: bannerImage,
            coverLight: bannerLightImage,
            coverDark: bannerDarkImage,
            isExcalidrawCover: isExcalidrawBanner,
            draft: frontmatter.draft || false,
            scheduled: isScheduled(date),
            wordCount,
            // Kept, not just measured: `cat blog/<slug>.md` over SSH renders
            // this body through glamour. Astro's rawContent() excludes the
            // frontmatter, which is what we want to hand a markdown renderer.
            rawContent,
        };
    });

    posts.sort((a, b) => b.date.getTime() - a.date.getTime());

    return posts;
}
