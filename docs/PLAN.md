# Plan

## Phases

| Phase | What you get | State |
|---|---|---|
| 1 | Design system, database, secure login, uploads, thumbnails, portfolio grid | Built |
| 2 | All homepage sections, full project view, contact forms, admin for all of them | Next |
| 3 | Likes, comments, reviews, sharing, phone swipe feed, hook reel, ad versions, before/after | |
| 4 | Live edit, drafts and history, blog, private pages, booking, currencies, PDF | |
| 5 | Analytics, email alerts, backups, SEO, speed, security, full testing | |

## How it fits together

- **Vercel** runs the website and the admin (Next.js, TypeScript, Tailwind).
- **Supabase** holds the database, your login and the thumbnails.
- **Bunny Stream** holds the videos. Your browser sends files straight to it. The website only hands out a pass for one upload.

Access is checked three times: before an admin page opens, again inside every action, and again by the rules in the database. The last one holds even if the first two had a mistake.

## Design rules

1. The page is neutral grey, like the walls of a colour-grading room, so your videos are the only strong colour.
2. One accent: grease-pencil yellow, the pencil editors used to mark film. It is a fill, never text, so it stays readable whatever colour you choose.
3. Things you press are round. Things you watch have square corners, because rounding a corner crops the picture.
4. The headline uses one typeface (Archivo) at different widths. Short lines go wide and long lines go narrow, like videos in different shapes.

## Database

### Built in Phase 1

| Table | Holds |
|---|---|
| `admins` | Who may use the admin |
| `site_content` | Site text, accent colour, default theme |
| `videos` | Each project: title, link, description, status, featured, order, thumbnail |
| `video_files` | The file behind a project: size, shape, length, state. Separate, so a file can be replaced while everything else stays |
| `media` | Thumbnails and other images |
| `categories`, `tags`, `video_categories`, `video_tags` | Filters and search words |
| `rate_limits` | Blocks repeated attempts. Visitor addresses are stored only as a scrambled code |

### Added later

| Phase | Tables |
|---|---|
| 2 | `sections`, `menus`, `packages`, `package_prices`, `process_steps`, `faqs`, `logos`, `messages`, `sample_requests`, plus project fields on `videos` (client, brief, goal, work done, tools, turnaround, AI note) |
| 3 | `likes`, `comments`, `reviews`, `review_links`, `video_versions`, `video_comparisons`, `shares` |
| 4 | `revisions` (drafts and history), `posts`, `private_pages`, `private_page_videos` |
| 5 | `events` (analytics), `alert_settings`, `backups` |

Each phase adds one new file in `supabase/migrations`. Existing data stays.
