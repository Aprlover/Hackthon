import { useMemo } from 'react'
import type { CutsceneScript } from '../data/storyScripts'
import { convertBattleCutsceneToVNScene } from '../data/visualNovelScripts'
import { GalgameNovelOverlay } from './GalgameNovelOverlay'

interface Props {
  script: CutsceneScript
  onComplete: (insightWon?: boolean) => void
}

/**
 * Upgraded full-screen Galgame Visual Novel battle pre-cutscene.
 * Preserves the exact CutsceneScript prop contract while rendering
 * full-proportion Kyoto-Animation/Shinkai transparent standing portraits
 * over painted backgrounds with dialogue log, auto-play, and insight choices.
 */
export function StoryCutsceneOverlay({ script, onComplete }: Props) {
  const vnScene = useMemo(() => convertBattleCutsceneToVNScene(script), [script])
  return <GalgameNovelOverlay scene={vnScene} onComplete={onComplete} />
}
