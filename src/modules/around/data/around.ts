// Around You seed data — fake, no API yet. 1:1 with the prototype's PEERS array
// (C.orange → 'orange', C.teal → 'teal'; Icon.flame → 'flame', etc.).
import type { Peer } from '../types';

/** Emoji reactions in the React-button popover (legit content, not icon stand-ins). */
export const REACTIONS = ['👏', '🔥', '💪', '🎉', '👀'] as const;

/** Program label shown on a peer's profile hero (1:1 with STUDENT.program). */
export const PEER_PROGRAM = 'B.Tech · Computer Science';

/** Static "in common" sections on a peer profile (no API yet). */
export const SHARED_COURSES = ['Operating Systems', 'Data Structures', 'DBMS'];
export const CLUBS = ['Competitive Coding Club', 'Robotics Workshop'];

export const PEERS: Peer[] = [
  {
    id: 'pr1',
    who: 'Priya S.',
    av: 'PS',
    tone: 'orange',
    what: 'earned the',
    highlight: 'Streak Star',
    tail: 'badge',
    icon: 'flame',
    when: '20m ago',
    hrs: 0.3,
    claps: 12,
    detail: '10 days in a row — consistency pays off.',
    level: 16,
    streak: 18,
  },
  {
    id: 'pr2',
    who: 'Karan M.',
    av: 'KM',
    tone: 'teal',
    what: 'solved this week’s',
    highlight: 'hardest coding problem',
    tail: '',
    icon: 'code',
    when: '1h ago',
    hrs: 1,
    claps: 23,
    detail: 'Cracked the sliding-window challenge in 14 min.',
    level: 15,
    streak: 9,
  },
  {
    id: 'pr3',
    who: 'Diya R.',
    av: 'DR',
    tone: 'orange',
    what: 'reached',
    highlight: 'Level 15',
    tail: '',
    icon: 'trophy',
    when: '2h ago',
    hrs: 2,
    claps: 8,
    detail: 'Now #3 on the class leaderboard.',
    level: 15,
    streak: 7,
  },
  {
    id: 'pr4',
    who: 'Rohan K.',
    av: 'RK',
    tone: 'teal',
    what: 'hit a',
    highlight: '15-day streak',
    tail: '',
    icon: 'flame',
    when: '4h ago',
    hrs: 4,
    claps: 5,
    detail: 'Longest active streak in Section A.',
    level: 13,
    streak: 15,
  },
  {
    id: 'pr5',
    who: 'Sneha P.',
    av: 'SP',
    tone: 'orange',
    what: 'topped the',
    highlight: 'OS quiz',
    tail: 'with 10/10',
    icon: 'target',
    when: '6h ago',
    hrs: 6,
    claps: 17,
    detail: 'Perfect score on Paging & Page Replacement.',
    level: 14,
    streak: 5,
  },
  {
    id: 'pr6',
    who: 'Arjun V.',
    av: 'AV',
    tone: 'teal',
    what: 'won a',
    highlight: 'Quiz Duel',
    tail: 'vs Karan',
    icon: 'users',
    when: 'Yesterday',
    hrs: 28,
    claps: 9,
    detail: 'A nail-biter — won on the final question.',
    level: 12,
    streak: 3,
  },
];
