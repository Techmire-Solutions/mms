SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
WITH owner_rows AS (
  SELECT DISTINCT ON (lower(trim(tu.login_email)))
    tu.workspace_subdomain AS subdomain,
    w.madrasa_name,
    LEFT(
      COALESCE(
        NULLIF(trim(tu.name), ''),
        NULLIF(trim(c.name), ''),
        NULLIF(trim(w.madrasa_name), ''),
        lower(trim(tu.login_email))
      ),
      160
    ) AS owner_name,
    lower(trim(tu.login_email)) AS owner_email,
    LEFT(
      COALESCE(cp.full_phone, NULLIF(trim(w.phone), '')),
      32
    ) AS owner_phone,
    CASE
      WHEN lower(trim(c.gender)) IN ('male', 'female') THEN lower(trim(c.gender))
      ELSE NULL
    END AS owner_gender
  FROM tenant_users tu
  JOIN workspaces w ON w.subdomain = tu.workspace_subdomain
  LEFT JOIN contacts c
    ON c.workspace_subdomain = tu.workspace_subdomain
   AND c.id = tu.contact_id
   AND c.deleted_at IS NULL
  LEFT JOIN LATERAL (
    SELECT
      CASE
        WHEN NULLIF(trim(p.number), '') LIKE '+%' THEN trim(p.number)
        WHEN NULLIF(trim(p.country_code), '') IS NOT NULL
          THEN trim(p.country_code) || trim(p.number)
        ELSE NULLIF(trim(p.number), '')
      END AS full_phone
    FROM contact_phones p
    WHERE p.workspace_subdomain = tu.workspace_subdomain
      AND p.contact_id = tu.contact_id
      AND NULLIF(trim(p.number), '') IS NOT NULL
    ORDER BY p.is_primary DESC, p.sort_order ASC
    LIMIT 1
  ) cp ON true
  WHERE tu.role = 'super_admin'
    AND tu.deleted_at IS NULL
    AND NULLIF(trim(tu.login_email), '') IS NOT NULL
  ORDER BY lower(trim(tu.login_email)), tu.created_at ASC
)
UPDATE platform_contacts pc
SET
  phone = COALESCE(NULLIF(trim(pc.phone), ''), o.owner_phone),
  gender = COALESCE(NULLIF(trim(pc.gender), ''), o.owner_gender),
  workspace_id = COALESCE(NULLIF(trim(pc.workspace_id), ''), o.subdomain),
  updated_at = now()
FROM owner_rows o
WHERE pc.deleted_at IS NULL
  AND lower(trim(pc.email)) = o.owner_email
  AND (
    (NULLIF(trim(pc.phone), '') IS NULL AND o.owner_phone IS NOT NULL)
    OR (NULLIF(trim(pc.gender), '') IS NULL AND o.owner_gender IS NOT NULL)
    OR (NULLIF(trim(pc.workspace_id), '') IS NULL AND o.subdomain IS NOT NULL)
  );
--> statement-breakpoint
WITH owner_rows AS (
  SELECT DISTINCT ON (lower(trim(tu.login_email)))
    tu.workspace_subdomain AS subdomain,
    w.madrasa_name,
    LEFT(
      COALESCE(
        NULLIF(trim(tu.name), ''),
        NULLIF(trim(c.name), ''),
        NULLIF(trim(w.madrasa_name), ''),
        lower(trim(tu.login_email))
      ),
      160
    ) AS owner_name,
    lower(trim(tu.login_email)) AS owner_email,
    LEFT(
      COALESCE(cp.full_phone, NULLIF(trim(w.phone), '')),
      32
    ) AS owner_phone,
    CASE
      WHEN lower(trim(c.gender)) IN ('male', 'female') THEN lower(trim(c.gender))
      ELSE NULL
    END AS owner_gender
  FROM tenant_users tu
  JOIN workspaces w ON w.subdomain = tu.workspace_subdomain
  LEFT JOIN contacts c
    ON c.workspace_subdomain = tu.workspace_subdomain
   AND c.id = tu.contact_id
   AND c.deleted_at IS NULL
  LEFT JOIN LATERAL (
    SELECT
      CASE
        WHEN NULLIF(trim(p.number), '') LIKE '+%' THEN trim(p.number)
        WHEN NULLIF(trim(p.country_code), '') IS NOT NULL
          THEN trim(p.country_code) || trim(p.number)
        ELSE NULLIF(trim(p.number), '')
      END AS full_phone
    FROM contact_phones p
    WHERE p.workspace_subdomain = tu.workspace_subdomain
      AND p.contact_id = tu.contact_id
      AND NULLIF(trim(p.number), '') IS NOT NULL
    ORDER BY p.is_primary DESC, p.sort_order ASC
    LIMIT 1
  ) cp ON true
  WHERE tu.role = 'super_admin'
    AND tu.deleted_at IS NULL
    AND NULLIF(trim(tu.login_email), '') IS NOT NULL
  ORDER BY lower(trim(tu.login_email)), tu.created_at ASC
)
INSERT INTO platform_contacts (
  id,
  name,
  email,
  phone,
  gender,
  kind,
  workspace_id,
  tags,
  notes
)
SELECT
  gen_random_uuid()::text,
  o.owner_name,
  o.owner_email,
  o.owner_phone,
  o.owner_gender,
  'workspace_admin',
  o.subdomain,
  '[]'::jsonb,
  'Migrated from workspace super admin (' || o.madrasa_name || ')'
FROM owner_rows o
WHERE NOT EXISTS (
  SELECT 1
  FROM platform_contacts pc
  WHERE pc.deleted_at IS NULL
    AND lower(trim(pc.email)) = o.owner_email
);
