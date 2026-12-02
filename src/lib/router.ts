'use client'

import { useEffect, useState, useCallback } from 'react'
import type { CtfTopic } from '@/lib/entry-group'

export type Route =
    | { name: 'home' }
    | { name: 'about' }
    | { name: 'archive' }
    | { name: 'stage'; slug: string }
    | { name: 'ctf'; topic?: CtfTopic }
    | { name: 'research' }
    | { name: 'research-entry'; slug: string }
    | { name: 'cheatsheets' }
    | { name: 'files' }
    | { name: 'games'; game?: string }
    | { name: 'clipped' }
    | { name: 'links' }
    | { name: 'notfound' }

export function parseHash(hash: string): Route {
    const h = hash.replace(/^#/, '').replace(/^\//, '')
    const parts = h.split('/').filter(Boolean)

    // decodeURIComponent throws URIError on malformed sequences — a link
    // like "#/tags/%" would crash the whole client tree on first load.
    const safeDecode = (s: string): string => {
        try {
            return decodeURIComponent(s)
        } catch {
            return s
        }
    }

    if (parts.length === 0) return { name: 'home' }
    if (parts[0] === 'about') return { name: 'about' }
    if (parts[0] === 'archive') return { name: 'archive' }
    if (parts[0] === 'stage' && parts[1])
        return { name: 'stage', slug: safeDecode(parts[1]) }
    if (parts[0] === 'ctf' || parts[0] === 'walkthroughs') {
        const topic: CtfTopic | undefined =
            parts[1] === 'race-condition' ? 'race-condition'
            : parts[1] === 'binary-exploitation' ? 'binary-exploitation'
            : parts[1] === 'kernel-exploitation' ? 'kernel-exploitation'
            : undefined
        return { name: 'ctf', topic }
    }
    if (parts[0] === 'research' && parts[1])
        return { name: 'research-entry', slug: safeDecode(parts[1]) }
    if (parts[0] === 'research')
        return { name: 'research' }
    if (parts[0] === 'cheatsheets' || parts[0] === 'cheat-sheets')
        return { name: 'cheatsheets' }
    if (parts[0] === 'files')
        return { name: 'files' }
    if (parts[0] === 'games')
        return parts[1]
            ? { name: 'games', game: safeDecode(parts[1]) }
            : { name: 'games' }
    if (parts[0] === 'clipped')
        return { name: 'clipped' }
    if (parts[0] === 'links')
        return { name: 'links' }

    return { name: 'notfound' }
}

export function routeToHash(route: Route): string {
    switch (route.name) {
        case 'home':
            return '#/'

        case 'about':
            return '#/about'

        case 'archive':
            return '#/archive'

        case 'stage':
            return `#/stage/${encodeURIComponent(route.slug)}`

        case 'ctf':
            return route.topic ? `#/ctf/${route.topic}` : '#/ctf'

        case 'research':
            return '#/research'

        case 'research-entry':
            return `#/research/${encodeURIComponent(route.slug)}`

        case 'cheatsheets':
            return '#/cheatsheets'

        case 'files':
            return '#/files'

        case 'games':
            return route.game ? `#/games/${encodeURIComponent(route.game)}` : '#/games'

        case 'clipped':
            return '#/clipped'

        case 'links':
            return '#/links'

        case 'notfound':
            return '#/404'
    }
}

export function useRouter() {
    // Same initial route for SSR and first client render
    const [route, setRoute] = useState<Route>({ name: 'home' })

    useEffect(() => {
        const updateRoute = () => {
            setRoute(parseHash(window.location.hash))
        }

        // Read hash only after hydration
        updateRoute()

        // Hash navigation is also used by the browser's Back/Forward buttons.
        // Keep those in sync when the router writes entries with pushState.
        window.addEventListener('popstate', updateRoute)
        window.addEventListener('hashchange', updateRoute)

        return () => {
            window.removeEventListener('popstate', updateRoute)
            window.removeEventListener('hashchange', updateRoute)
        }
    }, [])

    const navigate = useCallback((to: Route) => {
        const hash = routeToHash(to)

        if (window.location.hash !== hash) {
            // Updating location.hash can trigger native fragment scrolling.
            // pushState changes the shareable URL without moving the viewport;
            // update React state directly and let popstate handle history travel.
            window.history.pushState(null, '', hash)
            setRoute(parseHash(hash))
        } else {
            setRoute(parseHash(hash))
        }
    }, [])

    return {
        route,
        navigate,
    }
}
