import { skillName } from './api'

export type RoomTask = { kind: 'lesson' | 'problem' | 'project' | 'investigation' | 'questions'; id: string; title: string; done: boolean; count: number; target: number }
export type Room = { id: string; skill: string; part: number; parts: number; minutes: number; tasks: RoomTask[]; why?: string; done: number }

export const roomName = (room: Room) => (room.parts > 1 ? `${skillName(room.skill)}, part ${room.part}` : skillName(room.skill))
