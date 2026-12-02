// Turn flat SAN lines into a move trie, then walk it to find what the user
// should play at any given point.
//
//   lines: ["e4 c5 Nf3 d6", "e4 c5 Nc3"]  ->  e4 -> c5 -> { Nf3 -> d6, Nc3 }
//
// Everything is keyed by SAN at each node plus the resulting FEN, so the drill
// can (a) know the correct move, and (b) robustly match the state the user is
// actually looking at.
import { Chess } from 'chess.js'
import type { Opening } from './types'

export interface TrieNode {
  san: string
  fen: string
  /** children keyed by SAN */
  children: Map<string, TrieNode>
  /** set when a line can legally stop here (we stop quizzing) */
  terminal: boolean
  openingId: string
  depth: number
  parent: TrieNode | null
}

export interface OpeningTree {
  opening: Opening
  root: TrieNode
  /** every "user must move" position, in authoring order */
  cards: { san: string; fen: string; alternatives: string[]; path: string[] }[]
  /** moves the user plays vs moves the opponent plays, by ply parity */
  userIsWhite: boolean
}

export function buildTree(opening: Opening): OpeningTree {
  const userIsWhite = opening.side === 'white'
  const root = makeNode('', new Chess().fen(), opening.id, 0, null)
  root.terminal = false

  for (const line of opening.lines) {
    const chess = new Chess()
    const sans = line.trim().split(/\s+/).filter(Boolean)
    let node = root
    for (const san of sans) {
      const result = chess.move(san)
      if (!result) throw new Error(`${opening.id}: illegal move "${san}" in "${line}"`)
      const existing = node.children.get(result.san)
      if (existing) {
        node = existing
      } else {
        const child = makeNode(result.san, chess.fen(), opening.id, node.depth + 1, node)
        node.children.set(result.san, child)
        node = child
      }
    }
    node.terminal = true
  }

  return { opening, root, cards: collectCards(root, userIsWhite), userIsWhite }
}

function makeNode(
  san: string,
  fen: string,
  openingId: string,
  depth: number,
  parent: TrieNode | null,
): TrieNode {
  return { san, fen, children: new Map(), terminal: false, openingId, depth, parent }
}

/**
 * Walk the trie and emit one quiz card per position where it's the user's turn
 * and we know at least one correct move.
 */
function collectCards(root: TrieNode, userIsWhite: boolean) {
  const cards: OpeningTree['cards'] = []
  const walk = (node: TrieNode, path: string[]) => {
    const userToMove = userIsWhite ? node.depth % 2 === 0 : node.depth % 2 === 1
    if (node.children.size > 0 && userToMove) {
      cards.push({
        san: node.children.keys().next().value as string,
        fen: node.fen,
        alternatives: [...node.children.keys()],
        path: [...path],
      })
    }
    for (const [san, child] of node.children) walk(child, [...path, san])
  }
  walk(root, [])
  return cards
}

/** Stable card identity: this position, this expected move, this opening. */
export function cardKey(openingId: string, fen: string, san: string) {
  return `${openingId}|${fen.split(' ').slice(0, 4).join(' ')}|${san}`
}

/** Node reached by following SAN moves from the root, or null. */
export function nodeAt(tree: OpeningTree, path: string[]): TrieNode | null {
  let node: TrieNode = tree.root
  for (const san of path) {
    const next = node.children.get(normalizeSan(san))
    if (!next) return null
    node = next
  }
  return node
}

/** chess.js sometimes emits `Nbd7`/`exd5` — compare on a forgiving basis. */
export function normalizeSan(san: string) {
  return san
    .replace(/[+#!?]+$/g, '')
    .replace(/0/g, 'O')
    .trim()
}

export function sanMatches(a: string, b: string) {
  return normalizeSan(a) === normalizeSan(b)
}

/** Expand the trie into a nested plain object for rendering the line browser. */
export interface LineRender {
  san: string
  depth: number
  terminal: boolean
  userMove: boolean
  children: LineRender[]
}

export function renderLines(tree: OpeningTree): LineRender[] {
  const walk = (node: TrieNode, depth: number): LineRender[] => {
    return [...node.children.entries()].map(([san, child]) => ({
      san,
      depth,
      terminal: child.terminal && child.children.size === 0,
      userMove: tree.userIsWhite ? child.depth % 2 === 1 : child.depth % 2 === 0,
      children: walk(child, depth + 1),
    }))
  }
  return walk(tree.root, 0)
}

/** Longest line in the repertoire, in plies — used for "depth" badges. */
export function maxDepth(tree: OpeningTree) {
  let max = 0
  const walk = (n: TrieNode) => {
    max = Math.max(max, n.depth)
    for (const c of n.children.values()) walk(c)
  }
  walk(tree.root)
  return max
}

/**
 * Given a real game's move list, find where it left this opening's book.
 * Returns the matched ply count and the first divergence, or null if the game
 * never entered the book at all.
 */
export function traceGame(tree: OpeningTree, moves: string[]) {
  let node: TrieNode = tree.root
  let matched = 0
  for (;;) {
    if (node.children.size === 0) break // end of our book
    const played = moves[matched]
    if (played === undefined) break // game shorter than book (rare)
    const child = node.children.get(normalizeSan(played))
    if (!child) {
      // the user or the opponent deviated here
      return {
        matchedPlies: matched,
        fen: node.fen,
        playedSan: played,
        bookSan: [...node.children.keys()],
        leftBook: true,
      }
    }
    node = child
    matched++
    if (node.terminal && node.children.size === 0) {
      return { matchedPlies: matched, fen: node.fen, playedSan: '', bookSan: [], leftBook: false }
    }
  }
  return { matchedPlies: matched, fen: node.fen, playedSan: '', bookSan: [], leftBook: false }
}
