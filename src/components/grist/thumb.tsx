import { useGrist } from "grist-widget-sdk"
import { ImageOffIcon } from "lucide-react"

import { cn } from "@/lib/utils"

import { FileThumb, useFiles } from "@/components/grist/files"
import type { Row } from "@/components/grist/rows"

/** The first file of a row's cell, small and square: its picture, what it is when it is no picture, and a place of the same size when there is none. */
export function Thumb({ row, column, className }: { row: Row; column: string; className?: string }) {
  const { fetchAttachmentBlob } = useGrist()
  const cell = row.cells[column]
  const id = cell?.kind === "refs" ? cell.value[0] : undefined
  const files = useFiles(fetchAttachmentBlob, id ? [id] : [])
  return (
    <span className={cn("block size-12 shrink-0", className)}>
      {id ? (
        <FileThumb file={files.get(id)} name="" />
      ) : (
        <span className="flex size-full items-center justify-center rounded-md bg-muted text-muted-foreground">
          <ImageOffIcon aria-hidden className="size-1/3" />
        </span>
      )}
    </span>
  )
}
