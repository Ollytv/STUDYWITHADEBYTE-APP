import { Link } from 'react-router-dom';
import PublicLayout from '../../components/public/PublicLayout';
import { GUIDES, type Guide } from '../../data/guides';

const SITE = 'https://studibyte.space';

/** Category sections appear in this order; unknown categories follow, uncategorised guides last. */
const CATEGORY_ORDER = ['Grades & GPA', 'Study skills', 'Student life', 'Using StudiByte', 'Programming'];
const FALLBACK_CATEGORY = 'More guides';

const rank = (category: string) => {
  if (category === FALLBACK_CATEGORY) return CATEGORY_ORDER.length + 1;
  const i = CATEGORY_ORDER.indexOf(category);
  return i === -1 ? CATEGORY_ORDER.length : i;
};

function groupGuides(): [string, Guide[]][] {
  const groups = new Map<string, Guide[]>();
  for (const guide of GUIDES) {
    const key = guide.category ?? FALLBACK_CATEGORY;
    const list = groups.get(key);
    if (list) list.push(guide);
    else groups.set(key, [guide]);
  }
  return [...groups.entries()].sort(([a], [b]) => rank(a) - rank(b));
}

const readMinutes = (guide: Guide) => {
  const words = guide.content
    .filter(block => !block.startsWith('```'))
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
};

const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });

const groups = groupGuides();

/** Structured data for the index page. `<` is escaped so the text can never close the script tag. */
const LIST_JSON_LD = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  name: 'Study Guides',
  url: `${SITE}/guides`,
  mainEntity: {
    '@type': 'ItemList',
    itemListElement: GUIDES.map((guide, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: `${SITE}/guides/${guide.slug}`,
      name: guide.title,
    })),
  },
}).replace(/</g, '\\u003c');

export default function Guides() {
  return (
    <PublicLayout
      title="Study Guides for Nigerian Students | StudiByte"
      description="Practical study guides for Nigerian university and polytechnic students: GPA and CGPA, study techniques, attendance, exam prep, budgeting and student life."
    >
      <div className="max-w-3xl mx-auto px-6 py-16">
        <h1 className="text-3xl font-bold text-white mb-3">Study Guides</h1>
        <p className="text-white/70 mb-10">
          Practical, no-fluff guides on grades, study techniques and student life for university and polytechnic students.
        </p>

        {groups.map(([category, guides]) => (
          <section key={category} aria-labelledby={`cat-${category.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`} className="mb-12">
            <h2
              id={`cat-${category.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`}
              className="text-sm font-semibold uppercase tracking-widest text-green-400/80 mb-4"
            >
              {category}
            </h2>
            <ul className="space-y-6">
              {guides.map(guide => (
                <li key={guide.slug} className="border-b border-white/10 pb-6">
                  <Link
                    to={`/guides/${guide.slug}`}
                    className="text-xl font-semibold text-white hover:underline"
                  >
                    {guide.title}
                  </Link>
                  <p className="text-white/60 mt-2">{guide.description}</p>
                  <p className="text-xs text-white/40 mt-2">
                    {readMinutes(guide)} min read
                    {' · '}Updated <time dateTime={guide.updated}>{formatDate(guide.updated)}</time>
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: LIST_JSON_LD }} />
    </PublicLayout>
  );
}
