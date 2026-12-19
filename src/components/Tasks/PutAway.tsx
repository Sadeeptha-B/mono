/**
 * The tasks page's other view: everything put away, in one place rather than
 * folded under every column it came from.
 *
 * The board draws only work (`Board.tsx`). What has been done, dropped or
 * archived — tasks, epics, outcomes, whole areas — waits here, each able to
 * come back. It used to be a fold under every outcome, every epic and every
 * inbox, beside one for archived areas: a line of its own in every narrow
 * column, which grows without end, and once places could fold, hidden inside
 * the folded ones too. What Later lets go is Later's, and waits with it on the
 * timeline page.
 *
 * It is laid out as the board is, from the board's own `Row` and `Board`, so
 * turning the page over changes what is drawn and not where: each area a band
 * split by its rule, epics' cards down the left, their outcomes as columns
 * level with them, the epic's own `Tasks` after them, and the inbox last, all
 * in the board's order. What is put away is crossed out. It was a list per
 * area, most recent first, each line a card with the places it sat in written
 * above its title: a second picture of the same backlog, which had to be read
 * again from the start.
 *
 * Only the places that lead to something put away are drawn
 * (`putAwayShown`): an open epic is there as the card a dropped task in it
 * sits beside, and a board of empty columns would say nothing. A finished or
 * archived epic or outcome is drawn whole, as it was left — its outcomes and
 * tasks each in their own state, since finishing it never touched them — and
 * read-only, because it hides them and its card is where they come back from.
 * Something still open in there keeps its open ring and is not crossed out,
 * since it comes back open.
 *
 * Nothing here folds. The board's folds are kept by id and outcomes start
 * folded, so borrowing them would hide what is put away inside folded places,
 * which is what this view was made to stop; and folds of its own would be a
 * second set to keep. An archived area is the exception in look only: it is
 * drawn as the board draws a folded area, its name and what it holds, since
 * what is in it is the area's whole board, not something put away.
 */

import { memo, useMemo, useState } from 'react'

import { ArchiveIcon, CheckIcon, DoneRingIcon, DropIcon, ReopenIcon, RestoreIcon } from '../icons'
import { IconButton, revealOnHover } from '../ui'
import { useTasks } from '@/store/tasks'
import {
  childrenOf,
  isPutAway,
  putAwayShown,
  type Area,
  type Item,
} from '@/domain/tasks'
import { areaSummary, Board, Row } from './Board'
import { DeleteButton, liveInside } from './DeleteButton'

/**
 * One live area as the view takes it: the area, and the top of each thing put
 * away in it (`putAwayIn`), which the view counts and names but does not draw
 * in the order given. An archived area is put away whole and holds no tops of
 * its own here — what is in it is its board.
 */
export type AreaPutAway = { area: Area; tops: readonly Item[] }

/** What the view can be narrowed to. */
type Filter = 'all' | 'done' | 'dropped' | 'archived'

const FILTER_NAME: Record<Filter, string> = {
  all: 'All',
  done: 'Done',
  dropped: 'Dropped',
  archived: 'Archived',
}

/** How many things the view holds: what the switch to it counts. */
export const putAwayCount = (byArea: readonly AreaPutAway[]): number =>
  byArea.reduce((sum, { area, tops }) => sum + (area.archivedAt !== undefined ? 1 : tops.length), 0)

/**
 * Everything put away, as a board: a band per area that holds any of it, in
 * the board's order, archived areas among them as folded bands.
 *
 * Narrowed by a row of filters when it holds more than one kind of thing. A
 * filter left with nothing in it — its last item brought back — shows
 * everything again rather than an empty page.
 *
 * Drawn only while chosen. The page renders every second for the header's
 * timer, and this is the part of the backlog that grows without end, so the
 * counts and what each band draws are worked out per backlog snapshot and
 * filter, and the bands themselves (`memo`) are drawn again only when those
 * change, not per tick.
 */
export function PutAwayView({
  byArea,
  items,
}: {
  /** Every live area in the order both views draw them (`liveAreas`). */
  byArea: readonly AreaPutAway[]
  items: readonly Item[]
}) {
  const [chosen, setChosen] = useState<Filter>('all')

  const counts = useMemo(() => {
    const counted: Record<Filter, number> = { all: 0, done: 0, dropped: 0, archived: 0 }
    for (const { area, tops } of byArea) {
      if (area.archivedAt !== undefined) counted.archived++
      for (const top of tops) counted[putAwayState(top) as Exclude<PutAwayState, 'open'>]++
    }
    counted.all = counted.done + counted.dropped + counted.archived
    return counted
  }, [byArea])

  const filter = counts[chosen] > 0 ? chosen : 'all'

  // Every band, in the order the areas came in, which is the board's: an
  // archived area stands where it stood, so restoring it puts it back where
  // it is seen to be. Not sorted again here, which broke ties differently.
  const bands = useMemo((): Band[] => {
    const keep = (item: Item) => filter === 'all' || filter === putAwayState(item)
    const showsArchived = filter === 'all' || filter === 'archived'
    return byArea.flatMap(({ area, tops }): Band[] => {
      if (area.archivedAt !== undefined) return showsArchived ? [{ area, shown: null }] : []
      const shown = putAwayShown(tops, items, keep)
      return shown.size > 0 ? [{ area, shown }] : []
    })
  }, [byArea, items, filter])

  if (counts.all === 0) {
    return (
      <p className="mt-6 max-w-2xl text-sm text-muted">
        Nothing put away. Done, dropped and archived work waits here until you bring it
        back or delete it.
      </p>
    )
  }

  const kinds = (['done', 'dropped', 'archived'] as const).filter((f) => counts[f] > 0)

  return (
    <>
      {kinds.length > 1 && (
        <div role="group" aria-label="Show what is put away" className="mt-6 -ml-2 flex flex-wrap gap-1">
          {(['all', ...kinds] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setChosen(f)}
              aria-pressed={filter === f}
              className={`rounded-md px-2 py-0.5 text-xs transition ${
                filter === f ? 'bg-surface-raised text-bright' : 'text-muted hover:text-bright'
              }`}
            >
              {FILTER_NAME[f]} <span className="text-muted">{counts[f]}</span>
            </button>
          ))}
        </div>
      )}

      {/* The board's list of bands (`AreaList`): one rule above the first. */}
      <div className={`${kinds.length > 1 ? 'mt-4' : 'mt-8'} border-t border-line`}>
        {bands.map(({ area, shown }) =>
          shown === null ? (
            <ArchivedBand key={area.id} area={area} items={items} />
          ) : (
            <PutAwayBand key={area.id} area={area} shown={shown} items={items} />
          ),
        )}
      </div>
    </>
  )
}

/** A band to draw: an area and what of it `putAwayShown` named, or null for one archived whole. */
type Band = { area: Area; shown: ReadonlySet<string> | null }

/**
 * Which of a parent's children a place draws: every one, inside something put
 * away (`shown` null), which is drawn as it was left; otherwise only those
 * `putAwayShown` named.
 */
type Drawn = ReadonlySet<string> | null

const drawnUnder = (parentId: string, items: readonly Item[], shown: Drawn): Item[] => {
  const children = childrenOf(parentId, items)
  return shown === null ? children : children.filter((child) => shown.has(child.id))
}

/**
 * One area's band, as the board's (`AreaBand`): its name, a row per epic that
 * leads to something put away, and its inbox last, if anything put away sits
 * straight under it.
 */
const PutAwayBand = memo(function PutAwayBand({
  area,
  shown,
  items,
}: {
  area: Area
  shown: ReadonlySet<string>
  items: readonly Item[]
}) {
  const drawn = drawnUnder(area.id, items, shown)
  const epics = drawn.filter((child) => child.kind === 'epic')
  const inbox = drawn.filter((child) => child.kind === 'task')
  return (
    <section aria-label={`Put away in ${area.name}`} className="border-b border-line py-2">
      <Row side={<h2 className="min-w-0 text-lg text-bright wrap-break-word">{area.name}</h2>} />
      {epics.map((epic) => (
        <EpicRow key={epic.id} epic={epic} shown={shown} items={items} />
      ))}
      {inbox.length > 0 && (
        <Row side={<h3 className="text-sm text-body md:pt-2">Inbox</h3>}>
          <Board>
            <TaskList tasks={inbox} listLabel={`${area.name} inbox`} within={false} items={items} />
          </Board>
        </Row>
      )}
    </section>
  )
})

/**
 * An archived area, drawn as the board draws a folded one: its name, crossed
 * out, and what it holds on the line beside it, with Restore. It comes back as
 * it was, everything in it included.
 */
const ArchivedBand = memo(function ArchivedBand({ area, items }: { area: Area; items: readonly Item[] }) {
  const unarchiveArea = useTasks((s) => s.unarchiveArea)
  return (
    <section aria-label={`Archived area: ${area.name}`} className="border-b border-line py-2">
      <Row
        className="group/row"
        side={
          <div className="flex items-start gap-1.5">
            <StateMark state="archived" className="mt-1.5" />
            <h2 className="min-w-0 text-lg text-muted line-through wrap-break-word">{area.name}</h2>
          </div>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p className="text-sm text-muted md:pt-0.5">{areaSummary(area.id, items)}</p>
          <div className="flex items-center md:pt-0.5">
            <IconButton
              onClick={() => unarchiveArea(area.id)}
              label={`Restore ${area.name}`}
              hint="Restore"
              className={revealOnHover}
            >
              <RestoreIcon />
            </IconButton>
          </div>
        </div>
      </Row>
    </section>
  )
})

/**
 * An epic's row, as the board's (`EpicRow`): its card on the left, and on the
 * right its outcomes as columns, then its own tasks under `Tasks`.
 *
 * An epic put away is drawn whole and everything in it read-only; an open one
 * draws only what leads to something put away. Either way a row with nothing
 * on the right is its card alone.
 */
function EpicRow({
  epic,
  shown,
  items,
}: {
  epic: Item
  shown: ReadonlySet<string>
  items: readonly Item[]
}) {
  // An epic sits straight under its area, so it is never inside something put away.
  const whole = isPutAway(epic)
  const drawn = drawnUnder(epic.id, items, whole ? null : shown)
  const outcomes = drawn.filter((child) => child.kind === 'outcome')
  const tasks = drawn.filter((child) => child.kind === 'task')
  return (
    <Row
      label={`Epic: ${epic.title}`}
      side={<PlaceCard item={epic} within={false} items={items} />}
    >
      {(outcomes.length > 0 || tasks.length > 0) && (
        // The strip the board keeps clear for its `+` (`EpicBoard`), kept
        // here too, so a column is as wide on both views.
        <Board className="pr-9">
          {outcomes.map((outcome) => (
            <OutcomeColumn
              key={outcome.id}
              outcome={outcome}
              shown={shown}
              within={whole}
              items={items}
            />
          ))}
          {tasks.length > 0 && (
            <div className="min-w-0">
              {/* The board's heading (`EpicTasks`), without the fold. */}
              <h4 className="mb-2 border-b border-line px-1 pt-1 pb-1.5 text-[10px] font-medium tracking-widest text-muted uppercase">
                Tasks
              </h4>
              <TaskList
                tasks={tasks}
                listLabel={`${epic.title} tasks`}
                within={whole}
                items={items}
              />
            </div>
          )}
        </Board>
      )}
    </Row>
  )
}

/**
 * An outcome's column, as the board's (`OutcomeColumn`): its card and its
 * tasks beneath. An outcome put away is drawn whole, as an epic is.
 */
function OutcomeColumn({
  outcome,
  shown,
  within,
  items,
}: {
  outcome: Item
  shown: ReadonlySet<string>
  within: boolean
  items: readonly Item[]
}) {
  const whole = within || isPutAway(outcome)
  const tasks = drawnUnder(outcome.id, items, whole ? null : shown).filter(
    (child) => child.kind === 'task',
  )
  return (
    <section aria-label={`Outcome: ${outcome.title}`} className="flex min-w-0 flex-col gap-2">
      <PlaceCard item={outcome} within={within} items={items} />
      {tasks.length > 0 && (
        <TaskList
          tasks={tasks}
          listLabel={`${outcome.title} tasks`}
          within={whole}
          items={items}
        />
      )}
    </section>
  )
}

/**
 * An epic's or outcome's card, as the board's (`ContainerCard`).
 *
 * An open place above something put away is drawn as on the board, without
 * its actions: it is only where things sit. One put away is crossed out, with
 * its state in front of `Epic` or `Outcome`, and is where it, and what it
 * holds, come back from. Inside something put away, it says its state and
 * offers nothing.
 */
function PlaceCard({
  item,
  within,
  items,
}: {
  item: Item
  within: boolean
  items: readonly Item[]
}) {
  const away = isPutAway(item)
  const Heading = item.kind === 'epic' ? 'h3' : 'h4'
  return (
    <div className="group/row rounded-xl border border-muted bg-surface/40 px-3 py-2.5">
      {/* Wraps, so a delete that asks first takes a line of its own. */}
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <span className="flex items-center gap-1.5">
          {(away || within) && <StateMark state={putAwayState(item)} />}
          <span className="text-[10px] font-medium tracking-widest text-muted uppercase">
            {item.kind === 'epic' ? 'Epic' : 'Outcome'}
          </span>
        </span>
        {away && !within && <BringBack item={item} items={items} />}
      </div>
      <Heading
        className={`mt-0.5 text-sm wrap-break-word ${away ? 'text-muted line-through' : 'text-bright'}`}
      >
        {item.title}
      </Heading>
    </div>
  )
}

/** A column's tasks, as the board's (`TaskList`), each in its own state. */
function TaskList({
  tasks,
  listLabel,
  within,
  items,
}: {
  tasks: readonly Item[]
  listLabel: string
  within: boolean
  items: readonly Item[]
}) {
  return (
    <ul aria-label={listLabel} className="flex flex-col gap-2">
      {tasks.map((task) => (
        <TaskRow key={task.id} task={task} within={within} items={items} />
      ))}
    </ul>
  )
}

/**
 * A task, as the board's finished row (`DoneRow`): its state where the box
 * would be, its title crossed out when it is put away itself, and, unless it
 * sits inside something put away, Reopen or Restore and Delete.
 */
function TaskRow({ task, within, items }: { task: Item; within: boolean; items: readonly Item[] }) {
  const away = isPutAway(task)
  return (
    <li className="group/row rounded-lg border border-line px-3 py-2">
      {/* Wraps, so a delete that asks first drops to a line of its own
          rather than squeezing the title. */}
      <div className="flex flex-wrap items-start gap-x-2">
        <StateMark state={putAwayState(task)} className="mt-[3px]" />
        <span
          className={`min-w-0 flex-1 basis-24 text-sm text-muted wrap-break-word ${
            away ? 'line-through' : ''
          }`}
        >
          {task.title}
        </span>
        {away && !within && <BringBack item={task} items={items} />}
      </div>
    </li>
  )
}

/**
 * Bringing something put away back, or deleting it. An archived item can also
 * be finished; restoring it brings it back as it was, finished or not, so
 * archived ones offer Restore and finished ones Reopen.
 */
function BringBack({ item, items }: { item: Item; items: readonly Item[] }) {
  const reopenItem = useTasks((s) => s.reopenItem)
  const unarchiveItem = useTasks((s) => s.unarchiveItem)
  const deleteItem = useTasks((s) => s.deleteItem)
  return (
    <span className="-my-0.5 -mr-1.5 ml-auto flex flex-wrap items-center justify-end">
      {item.archivedAt !== undefined ? (
        <IconButton
          onClick={() => unarchiveItem(item.id)}
          label={`Restore ${item.title}`}
          hint="Restore"
          className={revealOnHover}
        >
          <RestoreIcon />
        </IconButton>
      ) : (
        <IconButton
          onClick={() => reopenItem(item.id)}
          label={`Reopen ${item.title}`}
          hint="Reopen"
          className={revealOnHover}
        >
          <ReopenIcon />
        </IconButton>
      )}
      <DeleteButton
        title={item.title}
        inside={liveInside(item.id, items)}
        onDelete={() => deleteItem(item.id)}
        className={revealOnHover}
      />
    </span>
  )
}

/** Where a put-away item stands. Archived wins: it is what hides the item. */
type PutAwayState = 'open' | 'done' | 'dropped' | 'archived'

const putAwayState = (item: Item): PutAwayState =>
  item.archivedAt !== undefined ? 'archived' : item.status

const STATE_NAME: Record<PutAwayState, string> = {
  open: 'Open',
  done: 'Done',
  dropped: 'Dropped',
  archived: 'Archived',
}

/**
 * The mark in front of a put-away title: a tick, a struck circle, a box, or an
 * empty ring for something still open inside what was put away. Its name is
 * read before the title and shown on hover.
 */
function StateMark({ state, className = '' }: { state: PutAwayState; className?: string }) {
  const name = STATE_NAME[state]
  return (
    <span title={name} className={`shrink-0 ${state === 'done' ? 'text-deep/80' : 'text-muted'} ${className}`}>
      {state === 'done' ? (
        <CheckIcon />
      ) : state === 'dropped' ? (
        <DropIcon />
      ) : state === 'archived' ? (
        <ArchiveIcon />
      ) : (
        <DoneRingIcon done={false} />
      )}
      <span className="sr-only">{name}: </span>
    </span>
  )
}
