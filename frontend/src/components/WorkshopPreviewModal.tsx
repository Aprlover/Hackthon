import type { UnchartedFrontierSpot } from '../data/storyScripts'
import type { WrongNotebookItem } from '../types'
import type { ForgedGameItem } from '../utils/gameForgeStore'
import { GameForgeModal } from './gameforge/GameForgeModal'

interface Props {
  selectedSpot?: UnchartedFrontierSpot | null
  continentUnified?: boolean
  wrongNotebook?: WrongNotebookItem[]
  initialTopicDraft?: {
    topicPrompt: string
    worldId?: string
    subject?: string
    seedKeywords?: string[]
  } | null
  initialPlayGame?: ForgedGameItem | null
  onPinFrontierDraft?: (spotId: string, subjectName: string, regionName: string) => void
  onGoTeaHouse: () => void
  onLibraryChanged?: () => void
  onClose: () => void
}

/**
 * Replaces the legacy static locked preview with the live Dual-Engine "万象游戏工坊 (Game Forge)"
 * while retaining Uncharted Frontier pinning support seamlessly.
 */
export function WorkshopPreviewModal(props: Props) {
  return <GameForgeModal {...props} />
}
