// The bar a pop-up is dragged by (see useDrag).
import { colors } from './theme'
import type { useDrag } from './useDrag'

/** The bar to drag a pop-up by. */
export function DragBar({ handle }: { handle: ReturnType<typeof useDrag>['handle'] }) {
  return (
    <div
      {...handle}
      title="Drag to move"
      style={{
        cursor: 'move',
        touchAction: 'none',
        userSelect: 'none',
        fontSize: 14,
        color: colors.secondary,
        textAlign: 'center',
        padding: '2px 0 6px',
        margin: '-6px 0 0',
      }}
    >
      ⠿ Drag to move
    </div>
  )
}
