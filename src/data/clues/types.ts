import type { PrincipleId } from '../theory'

/** One hand-written clue for one position in one line of one opening. */
export interface CuratedClue {
  /** the principle the clue is about; the drill shows its name as the label */
  principle: PrincipleId
  /** what to think about here, never what to play — see index.ts for the rules */
  text: string
}
