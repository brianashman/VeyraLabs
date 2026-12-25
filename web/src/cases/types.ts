import type { Mood } from '../places/finish'
import type { JobId } from './clinicSite'
import type { Thing } from '../places/things'
import type { Actor, Stop } from '../places/actors'
import type { Scape } from '../places/sound'
import type { Look } from '../places/look'
import type { Kit } from '../night/kit'
import type * as THREE from 'three'

/** The fixed places in a building where something can be read. Every place has all of them. */
export type SpotName = 'note' | 'screen' | 'log' | 'printout' | 'bin' | 'board' | 'label' | 'memo' | 'console'

/**
 * Where a spot is: the box the eye must be on, and the sheet drawn there (its middle and size, which way it faces).
 */
export type Spot = {
  name: string
  at: [number, number, number]; box: [number, number, number]
  sheet: { at: [number, number, number]; turn?: number; tilt?: number; flat?: boolean; w: number; h: number; size: number; paper?: string
    /** It is the screen of a Windows computer of this name, and what is written is in a window. */
    desktop?: string }
}

/** Who has come in: patients waiting, and the person the job is for. */
export type Visit = { waiting: number; morgan?: 'desk' | 'laptop'; grace?: 'chair' | 'laptop' }

/** A building that can be walked. It serves many problems; clinic.ts is the first. */
export type Place = {
  /** Drawn with the finishing passes, in this mood. */
  mood?: Mood
  id: string
  name: string
  start: { x: number; z: number; yaw: number }
  look: Look
  scape: Scape
  build: (kit: Kit, scene: THREE.Scene) => {
    people?: Actor[]; things?: Thing[]
    /** People the room moves itself, who can be talked to for as long as they are in it. */
    callers?: Actor[]
    /** Runs every frame, with where the player's eyes are: for people the room moves itself. */
    tick?: (seconds: number, eye: THREE.Vector3) => void
    /** Shows who is in the room now. */
    set?: (visit: Visit) => void
  } | void
  spots: Record<SpotName, Spot>
  /** Who goes to try a change, and the way there and back. A stop whose pose is walk is only a corner. */
  tries: { who: string; path: Stop[] }
  /** Other people's ways to the laptop and back. */
  errands?: Record<string, Stop[]>
  /** What people say when something is done near them: who, then their lines in turn. */
  reactions: Record<string, [string, ...string[]]>
}

/** What one spot holds for one problem. `lines` is what shows in the room, `clue` what goes in the notebook. */
export type Clue = { lines: string[]; title: string; text: string[]; clue: string }

export type Choice = { text: string; right?: boolean; why: string }

/**
 * One problem in a place: a short data file. Every clue must agree with what the exercise really breaks. A spot left
 * out says something harmless.
 */
export type Case = {
  title: string
  brief: string
  /** Names a job that has no exercise behind it. */
  id?: string
  /** The exercise that puts the same fault on a real machine. */
  exercise?: { id: string; system: 'linux' | 'windows' | 'rocky'; name: string }
  clues: Partial<Record<SpotName, Clue>>
  /** How many clues must be read before a conclusion can be offered. */
  enough: number
  questions: { ask: string; choices: Choice[] }[]
  /** Given on the phone one at a time, the vaguest first. */
  hints?: string[]
  /** What people send the phone, this many seconds after arriving. */
  messages?: { after: number; from: string; text: string }[]
  /** What can be repaired by hand on the server in the room. Without it the case has no console. */
  machine?: JobId
}

/** A spot as it is in the room for one problem. */
export type Evidence = Spot & Clue & { id: SpotName }
