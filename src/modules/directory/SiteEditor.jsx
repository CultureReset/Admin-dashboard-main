/**
 * Site editor — hero and category tiles for the public GCR site.
 *
 * Hero: platform_settings[site_hero] via /api/admin/settings/site_hero.
 * Tiles: the category_cards table via /api/admin/gcr/category-cards.
 *
 * The public home page reads both through GET /api/gcr/site-config
 * (gcr-api-clean #139, read by gcr-unified #61):
 *   site_hero       headline, subheadline, background_image_url, cta_text, cta_url
 *   category_cards  only tiles whose page is blank or "home" appear, in the home
 *                   rail, and only if they have a title and a link URL. The
 *                   subtitle is used as the icon when it is emoji only.
 * Every field is optional; anything unset keeps the built-in public text.
 */

import { Link } from 'react-router-dom';
import { Card, Notice, PageHeader } from '../../ui/primitives.jsx';
import { ConfigCard } from '../../components/ConfigCard.jsx';
import { CrudSection } from '../../ui/CrudSection.jsx';
import { createResource } from '../../api/createResource.js';
import { endpoints } from '../../api/endpoints.js';
import { columns, fields } from '../../lib/fields.jsx';
import { GCR_PAGES } from './entitySchema.js';

const heroSchema = {
  groups: [
    {
      title: 'Hero',
      fields: [
        fields.text('headline', 'Headline', {
          span: 2,
          help: 'Blank keeps the built-in public headline.',
        }),
        fields.text('subheadline', 'Subheadline', { span: 2 }),
        fields.image('background_image_url', 'Background image'),
        fields.text('cta_text', 'Button text', { help: 'The button only appears when both text and URL are set.' }),
        fields.url('cta_url', 'Button URL'),
      ],
    },
  ],
};

const categoryCardsResource = createResource({
  name: 'Category tile',
  listPath: () => endpoints.categoryCards.list(),
  createPath: () => endpoints.categoryCards.create(),
  itemPath: (id) => endpoints.categoryCards.item(id),
  listKeys: ['cards'],
  itemKeys: ['card'],
});

const isHomeTile = (values) => !values.page || values.page === 'home';
const EMOJI_ONLY = /^[\p{Extended_Pictographic}\uFE0F\u200D\s]{1,8}$/u;

const cardSchema = [
  fields.text('title', 'Title', { required: true, span: 2 }),
  fields.select('page', 'Page', [{ value: 'home', label: 'Home page' }, ...GCR_PAGES], {
    placeholder: 'Home page (blank)',
    help: 'Blank or "Home page" puts the tile in the home page rail. Tiles for other pages are not shown on the public site yet.',
  }),
  fields.text('subtitle', 'Icon (emoji)', {
    placeholder: '🍽️',
    help: 'Home tiles: a single emoji here becomes the tile icon. Any other text is not shown.',
    validate: (value) =>
      value && String(value).trim() && !EMOJI_ONLY.test(String(value))
        ? 'Use emoji only (up to a few), or leave blank.'
        : null,
  }),
  fields.text('category', 'Category'),
  fields.image('image_url', 'Image URL', {
    help: 'Shown in the icon slot on the home page. Leave blank to use the emoji.',
  }),
  fields.url('link_url', 'Link URL', {
    help: 'Where the tile goes. Home tiles without a link are not shown publicly.',
    validate: (value, values) =>
      isHomeTile(values) && !String(value ?? '').trim() ? 'Home tiles need a link URL.' : null,
  }),
  fields.sortOrder(),
  fields.bool('is_active', 'Active', { defaultValue: true }),
];

export default function SiteEditor() {
  return (
    <>
      <PageHeader
        title="Site editor"
        description="Hero content and category tiles for the public GCR site."
      />

      <Notice tone="info" title="Backed by the API">
        The hero is a row in <code className="mono">platform_settings</code> under the{' '}
        <code className="mono">site_hero</code> key. Tiles are rows in the{' '}
        <code className="mono">category_cards</code> table. The home page shows tiles whose page is
        blank or &ldquo;Home page&rdquo;. <strong>Once any home tile is active, the whole built-in
        category rail on the home page is replaced by your tiles</strong>, so add the full set.
        For rails and ordering on a public page, use <Link to="/content/rails">Page Rails</Link>.
      </Notice>

      <div style={{ height: 'var(--space-5)' }} />

      <div className="stack">
        <ConfigCard
          title="Homepage hero"
          subtitle="Headline, image, and call to action."
          schema={heroSchema}
          getPath={() => endpoints.settings.get(endpoints.settingsKeys.siteHero)}
          responseKeys={['value']}
        />

        <CrudSection
          title="Category tiles"
          description="The tiles linking to each category page."
          resource={categoryCardsResource}
          labelFor={(row) => row.title}
          createLabel="Add tile"
          emptyTitle="No category tiles"
          columns={[
            columns.thumb('image_url'),
            columns.primary('title', 'Tile'),
            {
              key: 'page',
              header: 'Page',
              value: (row) => row.page || 'home',
              render: (row) => row.page || 'home',
            },
            columns.text('subtitle', 'Icon'),
            columns.number('sort_order', 'Order'),
            columns.bool('is_active', 'Active'),
          ]}
          formSchema={cardSchema}
        />

        <Card
          title="Page rails"
          subtitle="The supported way to curate public pages."
          actions={
            <Link to="/content/rails" className="ui-btn ui-btn--primary ui-btn--sm">
              Open page rails
            </Link>
          }
        >
          <p className="muted">
            Rails control the carousels on every public page — manual rails hold businesses you pin
            by hand, algorithmic rails fill themselves. This is fully wired to the API.
          </p>
        </Card>
      </div>
    </>
  );
}
