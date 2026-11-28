import { useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import PublicLayout from '../../components/public/PublicLayout';
import { GUIDES, type Guide } from '../../data/guides';

const SITE = 'https://studibyte.space';
const AUTHOR = 'Adegbite Olaoluwa';
const AUTHOR_URL = `${SITE}/about`;
const LOGO_URL = `${SITE}/icons/icon-512x512.png`;
const LINK_CLASS = 'text-green-300 underline underline-offset-2 hover:text-green-200';

/**
 * `inline code`, **bold** and [label](href) inside a paragraph, list item or table cell.
 * Links: internal paths ("/guides/slug") use the router; only https:// URLs are
 * allowed externally. Anything else (javascript:, http:, //host) renders as plain text.
 */
function renderInline(text: string) {
  return text.split(/(\[[^\]]+\]\([^)\s]+\)|`[^`]+`|\*\*[^*]+\*\*)/g).map((part, i) => {
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
    if (link) {
      const [, label, href] = link;
      if (href.startsWith('/') && !href.startsWith('//')) {
        return <Link key={i} to={href} className={LINK_CLASS}>{label}</Link>;
      }
      if (href.startsWith('https://')) {
        return <a key={i} href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>{label}</a>;
      }
      return label;
    }
    if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={i} className="px-1.5 py-0.5 rounded bg-white/10 text-green-300 text-[0.9em]">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} className="font-semibold text-white">{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

const splitRow = (line: string) =>
  line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim());

function Block({ text }: { text: string }) {
  if (text.startsWith('```')) {
    const code = text.replace(/^```[a-z]*\n/, '').replace(/\n```$/, '');
    return (
      <pre className="overflow-x-auto rounded-xl bg-black/40 border border-white/10 p-4 text-sm leading-relaxed text-green-200">
        <code>{code}</code>
      </pre>
    );
  }
  if (text.startsWith('### ')) {
    return <h3 className="text-lg font-semibold text-white pt-2">{text.slice(4)}</h3>;
  }
  if (text.startsWith('## ')) {
    return <h2 className="text-xl font-bold text-white pt-4">{text.slice(3)}</h2>;
  }
  if (text.startsWith('- ')) {
    return (
      <ul className="list-disc pl-5 space-y-2">
        {text.split('\n').map((line, i) => (
          <li key={i}>{renderInline(line.replace(/^- /, ''))}</li>
        ))}
      </ul>
    );
  }
  if (/^\d+\.\s/.test(text)) {
    return (
      <ol className="list-decimal pl-5 space-y-2">
        {text.split('\n').map((line, i) => (
          <li key={i}>{renderInline(line.replace(/^\d+\.\s/, ''))}</li>
        ))}
      </ol>
    );
  }
  if (text.startsWith('|')) {
    const rows = text.split('\n').filter(Boolean);
    const [header, , ...body] = rows; // second row is the "---" divider
    return (
      <div className="overflow-x-auto rounded-xl border border-white/10">
        <table className="min-w-full text-sm border-collapse">
          <thead>
            <tr>
              {splitRow(header).map((cell, i) => (
                <th key={i} className="text-left font-semibold text-white bg-white/5 px-3 py-2.5 border-b border-white/10 align-top">
                  {renderInline(cell)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {body.map((row, r) => (
              <tr key={r} className={r % 2 ? 'bg-white/[0.02]' : undefined}>
                {splitRow(row).map((cell, c) => (
                  <td key={c} className="px-3 py-2.5 border-t border-white/5 align-top text-white/80">
                    {renderInline(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (text.startsWith('> ')) {
    return (
      <blockquote className="border-l-2 border-green-500/60 bg-white/[0.03] rounded-r-xl pl-4 pr-4 py-3 text-white/75">
        {renderInline(text.replace(/^> /, ''))}
      </blockquote>
    );
  }
  return <p>{renderInline(text)}</p>;
}

function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** Reading time from prose only; code blocks are skimmed, not read at 200 wpm. */
const wordCount = (guide: Guide) =>
  guide.content
    .filter(block => !block.startsWith('```'))
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length;

/** Same-category guides first, then the most recently updated, never the guide itself. */
function relatedGuides(current: Guide, limit = 3): Guide[] {
  return GUIDES
    .filter(g => g.slug !== current.slug)
    .sort((a, b) => {
      const sameA = a.category && a.category === current.category ? 1 : 0;
      const sameB = b.category && b.category === current.category ? 1 : 0;
      return sameB - sameA || b.updated.localeCompare(a.updated);
    })
    .slice(0, limit);
}

/** Structured data for search engines. `<` is escaped so the text can never close the script tag. */
function articleJsonLd(guide: Guide, minutes: number): string {
  const url = `${SITE}/guides/${guide.slug}`;
  const article: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: guide.title,
    description: guide.description,
    image: [guide.image ?? LOGO_URL],
    dateModified: guide.updated,
    inLanguage: 'en',
    author: { '@type': 'Person', name: AUTHOR, url: AUTHOR_URL },
    publisher: {
      '@type': 'Organization',
      name: 'StudiByte',
      logo: { '@type': 'ImageObject', url: LOGO_URL },
    },
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    timeRequired: `PT${minutes}M`,
  };
  // Only claim a publish date when we actually know it.
  if (guide.published) article.datePublished = guide.published;
  if (guide.category) article.articleSection = guide.category;

  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'Guides', item: `${SITE}/guides` },
      { '@type': 'ListItem', position: 3, name: guide.title, item: url },
    ],
  };
  return JSON.stringify([article, breadcrumbs]).replace(/</g, '\\u003c');
}

/** Unknown slug: show a real "not found" page and keep it out of the index (a redirect would create soft-404s). */
function GuideNotFound() {
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => { meta.remove(); };
  }, []);

  return (
    <PublicLayout title="Guide not found | StudiByte Guides" description="This guide does not exist or has moved.">
      <div className="max-w-2xl mx-auto px-6 py-24 text-center">
        <h1 className="text-2xl font-bold text-white mb-3">Guide not found</h1>
        <p className="text-white/60 mb-6">This guide does not exist or has moved.</p>
        <Link to="/guides" className={LINK_CLASS}>Browse all guides</Link>
      </div>
    </PublicLayout>
  );
}

export default function GuideDetail() {
  const { slug } = useParams<{ slug: string }>();
  const guide = GUIDES.find(g => g.slug === slug);

  if (!guide) {
    return <GuideNotFound />;
  }

  const minutes = Math.max(1, Math.round(wordCount(guide) / 200));
  const related = relatedGuides(guide);

  return (
    <PublicLayout title={`${guide.title} | StudiByte Guides`} description={guide.description}>
      <div className="max-w-2xl mx-auto px-6 py-16">
        <Link to="/guides" className="text-sm text-white/50 hover:text-white/80">
          ← All guides
        </Link>

        <article>
          <h1 className="text-3xl font-bold text-white mt-4 mb-2">{guide.title}</h1>
          <p className="text-white/60 mb-3">{guide.description}</p>
          <p className="text-xs text-white/40 mb-8">
            By{' '}
            <Link to="/about" rel="author" className="text-white/60 hover:text-white/80 underline underline-offset-2">
              {AUTHOR}
            </Link>
            , Founder &amp; Developer, StudiByte
            {guide.published && (
              <>
                {' · '}Published <time dateTime={guide.published}>{formatDate(guide.published)}</time>
              </>
            )}
            {' · '}Last updated <time dateTime={guide.updated}>{formatDate(guide.updated)}</time>
            {' · '}{minutes} min read
            {guide.category && <>{' · '}{guide.category}</>}
          </p>

          <div className="space-y-5 text-white/85 leading-relaxed">
            {guide.content.map((block, i) => (
              <Block key={i} text={block} />
            ))}
          </div>

          {guide.sources && guide.sources.length > 0 && (
            <section aria-labelledby="sources-heading" className="mt-10 pt-6 border-t border-white/10">
              <h2 id="sources-heading" className="text-lg font-bold text-white mb-3">
                Sources and further reading
              </h2>
              <ul className="list-disc pl-5 space-y-2 text-sm text-white/70">
                {guide.sources.map((source, i) => (
                  <li key={i}>
                    {source.url && source.url.startsWith('https://') ? (
                      <a href={source.url} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
                        {source.label}
                      </a>
                    ) : (
                      source.label
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <p className="mt-10 text-xs text-white/40 leading-relaxed">
            Educational information only. Rules differ between institutions, so check your own handbook.
            Spotted an error or have a suggestion?{' '}
            <Link to="/contact" className={LINK_CLASS}>Contact us</Link>.
          </p>
        </article>

        {related.length > 0 && (
          <nav aria-label="Related guides" className="mt-14 pt-8 border-t border-white/10">
            <h2 className="text-lg font-bold text-white mb-4">Keep reading</h2>
            <ul className="space-y-3">
              {related.map(g => (
                <li key={g.slug}>
                  <Link
                    to={`/guides/${g.slug}`}
                    className="block rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 hover:border-green-500/40 transition-colors"
                  >
                    <span className="block text-sm font-semibold text-white">{g.title}</span>
                    <span className="block text-xs text-white/50 mt-1">{g.description}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: articleJsonLd(guide, minutes) }} />
    </PublicLayout>
  );
}
