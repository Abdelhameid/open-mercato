# App Branding Configuration

## TLDR

Make the product name and icon configurable per deployment (`APP_NAME`, `APP_ICON_URL`) and reuse the
signed-in organization's logo for the document favicon and the driver PWA manifest. Deployments such
as Aya ERP can rebrand the browser title, backend shell, login/start pages and installer metadata
without forking the app or editing generated assets.

## Overview

- **Touched code**:
  - `apps/mercato/src/lib/appBranding.ts` — env resolution helpers and icon URL safety check.
  - `apps/mercato/src/lib/organizationBranding.ts` — organization logo/name lookup for server code.
  - `apps/mercato/src/lib/appBranding.server.ts` — request-cached organization branding resolution.
  - `apps/mercato/src/lib/metadata.ts` — localized title fallback through `APP_NAME`.
  - `apps/mercato/src/app/layout.tsx` — `generateMetadata()` with `applicationName` and dynamic icons.
  - `apps/mercato/src/app/(backend)/backend/layout.tsx`, `login/page.tsx`, `start/page.tsx` — shell,
    login and start page branding.
  - `packages/core/src/modules/auth/frontend/login.tsx` — optional `brandName`/`logoUrl`/`logoAlt` props.
  - `apps/mercato/src/modules/freight_operations/api/driver/manifest/route.ts` and
    `lib/driverManifest.ts` — dynamic driver PWA manifest.
  - The same app files in `packages/create-app/template/` (template sync).
- **Not touched**: organization branding storage/API (`/api/directory/organization-branding`), the
  backend chrome `brand` payload, theme tokens, auth behavior.

## Problem Statement

The app hard-coded `Open Mercato` and `/open-mercato.svg` in the document metadata, backend shell,
login page, start page and the static `public/driver.webmanifest`. The organization logo introduced by
[`2026-06-08-organization-sidebar-logo.md`](./2026-06-08-organization-sidebar-logo.md) was only used in
the backend sidebar. As a result:

- a deployment could not rename the product without editing code or generated files,
- the browser tab and installed driver app kept the upstream logo even after an organization uploaded
  its own,
- the static manifest served one install name for every organization and tenant.

This matters for white-labelled deployments that serve several organizations from one installation.

## Proposed Solution

### App-level configuration

Two optional environment variables, resolved at request time:

| Variable | Default | Used by |
|---|---|---|
| `APP_NAME` | localization fallback, then `Open Mercato` | browser title, backend shell product name, login heading, start page heading, driver manifest `name`, `metadata.applicationName` |
| `APP_ICON_URL` | `/open-mercato.svg` | favicon fallback, backend shell logo fallback, login logo, start page logo, driver manifest icon |

`resolveAppName(fallback?, env?)` gives `APP_NAME` precedence over the localized string passed by the
caller, then the built-in default. `resolveConfiguredAppName()` / `resolveConfiguredAppIconUrl()` expose
the raw configured value or `null`, so surfaces that should not invent a logo (the login page) can
render nothing extra when the deployment never configured branding.

### Organization-level override

For authenticated requests, the root layout resolves the current organization through
`resolveFeatureCheckContext` and `findOneWithDecryption` (tenant/organization scoped, soft-delete
aware) and uses `organizations.logo_url` as the favicon when it is a safe icon URL. Failures and
anonymous requests fall back to `APP_ICON_URL`.

`appBranding.server.ts` wraps the lookup in React `cache()` so `generateMetadata()` and any future
server component in the same request share one query. It short-circuits when no `auth_token` cookie is
present and catches every error, so metadata rendering never fails because of branding.

### Driver PWA manifest

`GET /api/freight_operations/driver/manifest` replaces the static `public/driver.webmanifest`. It is a
public route (`requireAuth: false`):

- anonymous callers receive `<APP_NAME> Driver` with the `APP_ICON_URL` icon;
- authenticated callers receive `<organization name> Driver` with the organization logo when one is
  configured, otherwise the app-level fallback;
- the response is `application/manifest+json` with `cache-control: private, no-store` so a branding
  change does not require clearing a CDN.

`DriverWorkspace` points the injected `<link rel="manifest">` at the new route.

### Icon URL safety

`isSafeIconUrl` accepts only:

- absolute `https://` URLs,
- same-origin paths starting with `/` but not `//`.

`http://` is rejected because the app's CSP `img-src` allows `'self' data: blob: https:`; an `http:`
logo would be blocked in the browser and would also be mixed content on an HTTPS deployment. The
organization branding validator still accepts `http://` URLs for the sidebar (rendered through the
chrome payload); those organizations keep the app-level favicon instead.

## Architecture

Resolution precedence:

| Surface | First | Second | Last |
|---|---|---|---|
| Product name | `APP_NAME` | localized `app.metadata.title` / `appShell.productName` / `app.page.title` / `auth.login.brandName` | `Open Mercato` |
| Favicon / PWA icon | safe organization logo | `APP_ICON_URL` | `/open-mercato.svg` |
| Backend shell logo | organization logo from `BackendChromePayload.brand` | `logo` prop built from `APP_ICON_URL` | `/open-mercato.svg` |
| Driver manifest name | organization name + ` Driver` | `APP_NAME` + ` Driver` | `Open Mercato Driver` |

The backend shell keeps the existing chrome precedence (`AppShell` prefers `brand.logo` over the static
`logo` prop); the new prop only changes the fallback before chrome data loads and for organizations
without a logo.

The root layout already resolves locale with `cookies()`/`headers()` and is rendered dynamically, so
`generateMetadata()` reading the session cookie does not change the rendering mode.

## Data Models

No schema changes. The feature reuses the additive organization fields introduced by the sidebar-logo
spec:

- `organizations.logo_url text null`
- `organizations.logo_preserve_aspect_ratio boolean not null default false`

`logo_preserve_aspect_ratio` is not applied to favicons or manifest icons: both are square icon
surfaces (`sizes: "any"`), so the manifest references the original asset URL and lets the platform
scale it.

## API Contracts

`GET /api/freight_operations/driver/manifest` (new, additive):

```json
{
  "name": "Aya Logistics Driver",
  "short_name": "Driver",
  "description": "Assigned trips, deliveries, rest breaks and SOS.",
  "start_url": "/backend/driver",
  "scope": "/backend/driver",
  "display": "standalone",
  "background_color": "#ffffff",
  "theme_color": "#0f172a",
  "icons": [{ "src": "https://cdn.example.com/logo.png", "sizes": "any", "type": "image/png", "purpose": "any" }]
}
```

- `metadata.GET.requireAuth = false`; the organization branding is applied only when the request
  carries a valid staff session and a resolvable organization scope.
- The removed `/driver.webmanifest` file was an app-local static asset (not a package contract); its
  only consumer was `DriverWorkspace`, updated in the same change.
- `LoginPage` gains optional props (`brandName`, `logoUrl`, `logoAlt`); existing callers that render
  `<LoginPage />` keep the previous defaults.

## UI

- **Root metadata**: localized `title`, `applicationName`, and `icons.icon`.
- **Backend shell**: product name and fallback logo; organization chrome branding continues to win.
- **Login**: configured brand name and logo; alt text is `auth.login.brandLogoAlt` (`{brand} logo`) so
  the word "logo" stays translated.
- **Start page**: configured name and icon; a remote icon is rendered with `unoptimized` so arbitrary
  hosts do not need `next.config` image allowlisting.
- **Driver workspace**: manifest link points at the dynamic route.

## Security

- Organization branding reads are scoped by tenant and organization through
  `resolveFeatureCheckContext`; failures return `null` rather than leaking data.
- The manifest is public read-only metadata; no record IDs or secrets are exposed beyond the
  organization display name and logo URL the user can already see in the backend chrome.
- Icon URLs are restricted to `https:` and same-origin paths, preventing `javascript:` /
  protocol-relative injection into `<link rel="icon">`.

## Integration Coverage

- `TC-FREIGHT-034-driver-manifest-branding`:
  - anonymous manifest returns the `APP_NAME`/`APP_ICON_URL` fallback,
  - an authenticated superadmin selecting an organization with a logo receives the organization name
    and logo,
  - the driver workspace injects `link[rel="manifest"]` pointing at the new route.
- Unit coverage:
  - `apps/mercato/src/lib/__tests__/appBranding.test.ts` — precedence, trimming, safe URLs.
  - `apps/mercato/src/lib/__tests__/metadata.test.ts` — localized title fallback.
  - `apps/mercato/src/lib/__tests__/organizationBranding.test.ts` — scope, unsafe logo rejection,
    failure fallback.
  - `apps/mercato/src/modules/freight_operations/lib/__tests__/driverManifest.test.ts` — manifest
    builder and icon type inference.
  - `apps/mercato/src/app/__tests__/layout.test.tsx` — organization favicon and `APP_ICON_URL`
    fallback.
  - `packages/core/src/modules/auth/__tests__/login-feature-check-once.test.tsx` — login branding
    props, default brand and computed alt text.

## Risks & Impact Review

| Risk | Severity | Mitigation | Residual |
|---|---|---|---|
| Branding lookup adds a DB query to every authenticated document request | Medium | Lookup only runs when an `auth_token` cookie is present; React `cache()` dedupes per request; all failures degrade to `null` | One scoped organization read per authenticated page render |
| A valid `http://` organization logo is accepted by the admin UI but ignored for favicon/manifest | Low | CSP already blocks `http:` images; the app-level icon is used instead | Sidebar and favicon can differ for `http:` logos until the logo is re-uploaded over HTTPS |
| Static pages become dynamic because `generateMetadata()` reads cookies | Low | The root layout already reads locale cookies/headers, so rendering was already dynamic | None known |
| Manifest changes are cached by the browser or a CDN | Low | `private, no-store` response headers | Repeated small manifest fetches |
| Env changes require a process restart | Low | Server env is read per request, but the deployment must restart after changing `.env` | Documented operational step |
| A fork removes the static `driver.webmanifest` but keeps an old service worker or bookmark | Low | The only in-repo consumer was updated; the SW is install/activate-only and does not cache the manifest | External bookmarks to the old path 404 |

## Final Compliance Report

- Tenant/organization scope enforced on every branding read; no cross-module ORM relations added.
- No new tables, migrations, DI keys, event IDs, ACL features or generated-file contracts.
- New API route is additive and documented with `openApi`; optional login props keep existing callers
  working.
- User-facing copy stays in i18n: the new `auth.login.brandLogoAlt` key ships in all six locale files.
- App changes are mirrored into `packages/create-app/template` (`yarn template:sync` passes).
- `.env.example` (app and template) documents both variables; the standalone-app customization guide
  lists them.

## Changelog

- **2026-12-12** — Initial implementation: `APP_NAME`/`APP_ICON_URL`, organization logo as favicon,
  login/start/backend-shell branding, dynamic driver PWA manifest replacing the static asset, unit and
  integration coverage, template sync.
