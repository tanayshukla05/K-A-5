import posthog from 'posthog-js'

const projectToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim()

// Analytics is opt-in and only runs on production deployments that have a
// PostHog project token configured. The site uses hash routes, so keep the
// hash in page-view URLs to distinguish sections and individual articles.
if (projectToken && process.env.NODE_ENV === 'production') {
  posthog.init(projectToken, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com',
    defaults: '2026-08-30',
    capture_pageview: 'history_change',
    capture_pageleave: false,
    disable_capture_url_hashes: false,
    disable_external_dependency_loading: true,
    disable_session_recording: true,
    autocapture: false,
    persistence: 'memory',
    person_profiles: 'never',
  })
}
