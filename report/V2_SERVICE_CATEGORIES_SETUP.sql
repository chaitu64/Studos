-- Additive, review-only seed for the service taxonomy consumed by the Add Service picker.
-- Does not rename/delete rows or change any existing category/content relationships.
-- Run only after reviewing the authenticated category preflight query in
-- docs/V2_SERVICE_CATEGORY_FIX.md. This proposal has NOT been executed.

BEGIN;

DO $preflight$
BEGIN
  IF to_regclass('studos_v2.categories') IS NULL THEN
    RAISE EXCEPTION 'Expected studos_v2.categories; refusing to seed a different schema';
  END IF;
  IF EXISTS (
    SELECT 1 FROM studos_v2.categories
    WHERE slug = 'student-services' AND parent_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Existing student-services slug has a parent; review the taxonomy before applying this seed';
  END IF;
END
$preflight$;

INSERT INTO studos_v2.categories (name, slug, parent_id)
VALUES ('Student Services', 'student-services', NULL)
ON CONFLICT (slug) DO NOTHING;

DO $child_preflight$
DECLARE service_root uuid;
BEGIN
  SELECT id INTO service_root
  FROM studos_v2.categories
  WHERE slug = 'student-services' AND parent_id IS NULL;

  IF service_root IS NULL THEN
    RAISE EXCEPTION 'Could not resolve the service category root';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM studos_v2.categories c
    JOIN (VALUES
      ('Web Development', 'service-web-development'),
      ('App Development', 'service-app-development'),
      ('UI/UX Design', 'service-ui-ux-design'),
      ('Graphic Design', 'service-graphic-design'),
      ('Video Editing', 'service-video-editing'),
      ('AI & Machine Learning', 'service-ai-machine-learning'),
      ('Data Science', 'service-data-science'),
      ('Tutoring', 'service-tutoring'),
      ('Content Writing', 'service-content-writing'),
      ('Digital Marketing', 'service-digital-marketing'),
      ('Other Services', 'service-other')
    ) AS proposed(name, slug) ON proposed.slug = c.slug
    WHERE c.parent_id IS DISTINCT FROM service_root
  ) THEN
    RAISE EXCEPTION 'A proposed service category slug already exists outside the service taxonomy; review before applying';
  END IF;
END
$child_preflight$;

INSERT INTO studos_v2.categories (name, slug, parent_id)
SELECT proposed.name, proposed.slug, root.id
FROM (VALUES
  ('Web Development', 'service-web-development'),
  ('App Development', 'service-app-development'),
  ('UI/UX Design', 'service-ui-ux-design'),
  ('Graphic Design', 'service-graphic-design'),
  ('Video Editing', 'service-video-editing'),
  ('AI & Machine Learning', 'service-ai-machine-learning'),
  ('Data Science', 'service-data-science'),
  ('Tutoring', 'service-tutoring'),
  ('Content Writing', 'service-content-writing'),
  ('Digital Marketing', 'service-digital-marketing'),
  ('Other Services', 'service-other')
) AS proposed(name, slug)
CROSS JOIN studos_v2.categories root
WHERE root.slug = 'student-services'
  AND root.parent_id IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM studos_v2.categories existing WHERE existing.slug = proposed.slug
  )
ON CONFLICT (slug) DO NOTHING;

-- Confirm the available service choices and their stable IDs after application.
SELECT child.id, child.name, child.slug, parent.slug AS parent_slug
FROM studos_v2.categories child
JOIN studos_v2.categories parent ON parent.id = child.parent_id
WHERE parent.slug = 'student-services'
ORDER BY child.name, child.slug;

COMMIT;
