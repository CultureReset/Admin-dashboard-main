/**
 * Reads everything an admin edits for one business's menus and content.
 *
 * The admin router has write routes for menus, drinks, happy hour, specials,
 * and events but no per-entity GET for the menu lists, so the read path is
 * the slug-scoped editor payload (GET /api/menu-editor/:slug/data, which
 * accepts the admin token). It is used instead of the public read model
 * (GET /api/gcr/entity/:slug) for two reasons:
 *
 *   - The public model returns a trimmed column set (no is_featured,
 *     is_catch_of_day, has_market_price, tags, image_path, is_active). The
 *     editor forms were pre-filled from it, and the item PUT routes write
 *     every field they are sent, so saving an item silently reset those
 *     flags and wiped its tags.
 *   - The public model hides inactive, past-dated and unavailable rows, so an
 *     admin could never see (or re-activate) them.
 *
 * Events and specials come from the admin list routes (all rows, inactive
 * included) when `rows` is set. The admin GETs are edge-cached for minutes,
 * so every read after a write carries a cache-buster.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, unwrapList } from '../../api/client.js';
import { endpoints } from '../../api/endpoints.js';

const bySortOrder = (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0);

/** The editor payload orders items by id; show them in the order the owner set. */
function orderSections(sections) {
  return (Array.isArray(sections) ? sections : []).map((section) => ({
    ...section,
    items: (Array.isArray(section.items) ? section.items : []).slice().sort(bySortOrder),
  }));
}

export function useEntityFull(slug, { rows = false } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(Boolean(slug));
  const [error, setError] = useState(null);
  const bust = useRef(0);

  const load = useCallback(
    async ({ fresh = false } = {}) => {
      if (!slug) {
        setData(null);
        setLoading(false);
        return null;
      }
      setLoading(true);
      setError(null);
      try {
        if (fresh) bust.current += 1;
        const query = bust.current ? { _: bust.current } : undefined;
        const adminQuery = { slug, limit: 500, _: bust.current || undefined };
        const [editor, events, specials] = await Promise.all([
          api.get(endpoints.menu.editorData(slug), { query }),
          rows ? api.get(endpoints.events.list(), { query: adminQuery }) : null,
          rows ? api.get(endpoints.specials.list(), { query: adminQuery }) : null,
        ]);
        const payload = {
          ...editor,
          menu_sections: orderSections(editor?.menu_sections),
          drink_sections: orderSections(editor?.drink_sections),
          happy_hour_sections: orderSections(editor?.happy_hour_sections),
          events: rows ? unwrapList(events, ['events']) : editor?.events || [],
          specials: rows ? unwrapList(specials, ['specials']) : editor?.specials || [],
        };
        setData(payload);
        return payload;
      } catch (err) {
        setError(err);
        setData(null);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [slug, rows],
  );

  useEffect(() => {
    load();
  }, [load]);

  const refresh = useCallback(() => load({ fresh: true }), [load]);

  return { data, loading, error, reload: refresh };
}

export default useEntityFull;
