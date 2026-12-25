/** The games as programs a desktop can list. A game's code is only loaded when its window is first opened. */
import { createElement, lazy, Suspense } from 'react'
import type { App } from '../screens/os/Shell'

const Sectors = lazy(() => import('./sectors/Sectors'))
const Cable = lazy(() => import('./cable/Cable'))

export const games = (desk: string): App[] => [
  { id: 'sectors', title: 'Bad Sectors', icon: 'sectors', size: [540, 520], body: createElement(Suspense, { fallback: null }, createElement(Sectors, { id: desk })) },
  { id: 'cable', title: 'Cable Run', icon: 'cable', size: [540, 500], body: createElement(Suspense, { fallback: null }, createElement(Cable, { id: desk })) },
]
