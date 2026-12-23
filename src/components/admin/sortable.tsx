"use client";
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useId, type ReactNode } from "react";
import { Grip } from "../icons";

type Item = { id: string };

/** Drag by the handle with a mouse, a finger, or the keyboard (Space, arrows, Space). */
export function SortableList<T extends Item>({ items, onReorder, render, label }: {
  items: T[]; onReorder: (items: T[]) => void; render: (item: T, handle: ReactNode) => ReactNode; label: (item: T) => string;
}) {
  const dndId = useId();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 80, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const end = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    onReorder(arrayMove(items, items.findIndex((i) => i.id === active.id), items.findIndex((i) => i.id === over.id)));
  };
  return (
    <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={end}>
      <SortableContext items={items} strategy={verticalListSortingStrategy}>
        <ul className="grid gap-2">{items.map((i) => <Row key={i.id} item={i} render={render} label={label(i)} fixed={items.length < 2} />)}</ul>
      </SortableContext>
    </DndContext>
  );
}

function Row<T extends Item>({ item, render, label, fixed }: { item: T; render: (item: T, handle: ReactNode) => ReactNode; label: string; fixed: boolean }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  const handle = fixed ? null : (
    <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Move ${label}`}
      className="grid h-11 w-9 flex-none cursor-grab touch-none place-items-center rounded-full text-soft active:cursor-grabbing"><Grip /></button>
  );
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={isDragging ? "relative z-10 opacity-90 outline-2 outline-text" : ""}>
      {render(item, handle)}
    </li>
  );
}
