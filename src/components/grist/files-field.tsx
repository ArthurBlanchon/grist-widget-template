import { useCallback, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from "react"

import { gristErrorText, useGrist, useMessages } from "grist-widget-sdk"
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon, Loader2Icon, PlusIcon, XIcon } from "lucide-react"

import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

import type { FieldControlProps } from "@/components/grist/field"
import { FilePreview, FileThumb, kindOf, sent, useFileNames, useFiles } from "@/components/grist/files"
import { filesMessages } from "@/components/grist/files-messages"

/** A cell with more files shows these, and the rest when asked. */
const SHOWN = 12

type Pending = { key: number; name: string }

export function FilesField({
  id,
  value,
  onChange,
  disabled,
  labels,
  labelledBy,
  invalid,
  describedBy,
  onBusy,
  onAdd,
  arriving = false,
}: FieldControlProps & {
  /** Told each time files start on their way to the document, and each time they are done, even after the field is gone: the form waits to save. */
  onBusy?: (busy: boolean) => void
  /**
   * A file arrived: its ids, and the list this field held if the form holds
   * none. The form adds them to the row's list as it is then. Without it,
   * the field gives its own list with `onChange`.
   */
  onAdd?: (ids: string[], held: string[]) => void
  /** Files are on their way that this field didn't start: sent before the row was left. */
  arriving?: boolean
}) {
  const t = useMessages(filesMessages)
  const { fetchAttachmentBlob, getAttachmentUrl, uploadAttachment } = useGrist()
  const fetchBlob = useCallback(
    async (file: number) => {
      const own = sent.get(file)
      if (!own) return fetchAttachmentBlob(file)
      const address = await getAttachmentUrl(file).then(
        (url) => url.split("?")[0],
        () => undefined,
      )
      return { blob: own, contentType: own.type, address }
    },
    [fetchAttachmentBlob, getAttachmentUrl],
  )
  const ids = Array.isArray(value) ? value.map(Number).filter((n) => Number.isInteger(n) && n > 0) : []
  // The cell as the last upload left it: several files land one after the other.
  const latest = useRef(ids)
  // oxlint-disable-next-line react/refs -- written at each render, read by an upload that ends after it
  latest.current = ids

  const [all, setAll] = useState(false)
  const [open, setOpen] = useState<number | null>(null)
  const shown = all ? ids : ids.slice(0, SHOWN)
  // The files shown, and the one opened large: "next" reaches past the ones shown.
  const onScreen = open === null || shown.includes(open) ? shown : [...shown, open]
  const files = useFiles(fetchBlob, onScreen)
  const name = useFileNames(onScreen)

  const [pending, setPending] = useState<Pending[]>([])
  const [problems, setProblems] = useState<string[]>([])
  const [over, setOver] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const serial = useRef(0)

  async function add(list: FileList | File[]) {
    const chosen = [...list]
    if (disabled || chosen.length === 0) return
    const queued = chosen.map((file) => ({ key: ++serial.current, name: file.name, file }))
    setPending((p) => [...p, ...queued])
    setProblems([])
    onBusy?.(true)
    for (const { key, name, file } of queued) {
      try {
        // Its content, not the file on the disk: deleted or edited there later, the browser refuses it, or gives another.
        const own = new File([await file.arrayBuffer()], name, { type: file.type })
        // The SDK's alert too: this field may be gone when Grist refuses the file.
        const up = await uploadAttachment(own, { fileName: name })
        const held = latest.current
        const fresh = up.ids.filter((n) => !held.includes(n))
        for (const n of fresh) sent.set(n, own)
        latest.current = [...held, ...fresh]
        if (onAdd) onAdd(fresh.map(String), held.map(String))
        else onChange(latest.current.map(String))
      } catch (err) {
        setProblems((p) => [...p, t("fileNotUploaded", { name, error: gristErrorText(err) })])
      } finally {
        setPending((p) => p.filter((q) => q.key !== key))
      }
    }
    onBusy?.(false)
  }

  // With none sent from here, those sent before the row was left are still on their way: their names went with it.
  const coming = arriving && pending.length === 0 ? [{ key: 0, name: "" }] : pending

  const remove = (gone: number) => onChange(ids.filter((n) => n !== gone).map(String))

  const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files")
  function drop(e: DragEvent) {
    if (!hasFiles(e)) return
    e.preventDefault()
    setOver(false)
    void add(e.dataTransfer.files)
  }
  function paste(e: ClipboardEvent) {
    if (e.clipboardData.files.length === 0) return
    e.preventDefault()
    void add(e.clipboardData.files)
  }

  // The file shown large, and its neighbours.
  const at = open === null ? -1 : ids.indexOf(open)
  const step = (by: number) => setOpen(ids[(at + by + ids.length) % ids.length] ?? null)
  const large = open === null ? undefined : files.get(open)
  function keys(e: KeyboardEvent) {
    if (ids.length < 2) return
    if (e.key === "ArrowLeft") step(-1)
    if (e.key === "ArrowRight") step(1)
  }

  return (
    <div
      id={disabled ? id : undefined}
      role="group"
      aria-labelledby={labelledBy}
      aria-describedby={invalid ? describedBy : undefined}
      data-over={over ? "" : undefined}
      onDragOver={(e) => {
        if (disabled || !hasFiles(e)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = "copy"
        setOver(true)
      }}
      onDragLeave={(e) => {
        // Leaving for one of its own elements is still over it.
        if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setOver(false)
      }}
      onDrop={disabled ? undefined : drop}
      onPaste={disabled ? undefined : paste}
      className="@container relative flex flex-col gap-2 rounded-lg outline-dashed outline-2 outline-offset-4 outline-transparent transition-colors data-over:bg-accent data-over:outline-primary"
    >
      {ids.length + coming.length > 0 ? (
        <ul className="grid grid-cols-2 gap-2 @3xs:grid-cols-4 @lg:grid-cols-6">
          {shown.map((file) => (
            <li key={file} className="relative min-w-0">
              <button
                type="button"
                onClick={() => setOpen(file)}
                aria-label={t("fileOpen", { name: name(file) })}
                className="flex w-full flex-col gap-1 rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <FileThumb file={files.get(file)} name={name(file)} />
                <span className="w-full truncate text-xs text-muted-foreground">{name(file)}</span>
              </button>
              {disabled ? null : (
                <Button
                  type="button"
                  size="icon-xs"
                  variant="secondary"
                  className="absolute top-1 right-1 rounded-full shadow-sm"
                  aria-label={t("fileRemove", { name: name(file) })}
                  onClick={() => remove(file)}
                >
                  <XIcon />
                </Button>
              )}
            </li>
          ))}
          {coming.map((p) => (
            <li key={`up-${p.key}`} className="flex min-w-0 flex-col gap-1" aria-busy>
              <span className="flex aspect-square w-full items-center justify-center rounded-md bg-muted">
                <Loader2Icon className="size-4 animate-spin text-muted-foreground" aria-hidden />
              </span>
              <span className="truncate text-xs text-muted-foreground">{p.name}</span>
            </li>
          ))}
        </ul>
      ) : disabled ? (
        <p className="text-sm text-muted-foreground">{labels.none}</p>
      ) : null}

      {ids.length > shown.length ? (
        <Button type="button" size="sm" variant="ghost" className="self-start" onClick={() => setAll(true)}>
          {t("filesAll", { n: ids.length })}
        </Button>
      ) : null}

      {disabled ? null : (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed px-3 py-2">
          <Button id={id} type="button" size="sm" variant="outline" onClick={() => picker.current?.click()}>
            <PlusIcon />
            {t("filesAdd")}
          </Button>
          <span className="text-xs text-muted-foreground">{t("filesDrop")}</span>
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            aria-label={t("filesAdd")}
            onChange={(e) => {
              if (e.target.files) void add(e.target.files)
              e.target.value = ""
            }}
          />
        </div>
      )}

      <p role="status" className="sr-only">
        {coming.length ? t("filesUploading", { n: coming.length }) : ""}
      </p>
      {problems.map((problem) => (
        <p key={problem} role="alert" className="text-xs text-destructive">
          {problem}
        </p>
      ))}

      <Dialog open={at >= 0} onOpenChange={(now) => (now ? undefined : setOpen(null))}>
        <DialogContent showCloseButton={false} className="flex max-h-svh flex-col overflow-y-auto sm:max-w-2xl" onKeyDown={keys}>
          <DialogClose render={<Button type="button" size="icon-sm" variant="ghost" className="absolute top-2 right-2" aria-label={t("close")} />}>
            <XIcon />
          </DialogClose>
          <DialogHeader className="pr-8">
            <DialogTitle className="truncate leading-normal">{open === null ? "" : name(open)}</DialogTitle>
            <DialogDescription>{t("filePosition", { i: at + 1, n: ids.length })}</DialogDescription>
          </DialogHeader>
          {/* The preview gives way to a short widget: the title and the buttons stay in view. */}
          <div className="flex h-96 min-h-24 items-center justify-center overflow-hidden rounded-lg bg-muted">
            {open === null ? null : <FilePreview file={files.get(open)} name={name(open)} />}
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
            {ids.length > 1 ? (
              <Button type="button" size="sm" variant="outline" onClick={() => step(-1)}>
                <ChevronLeftIcon />
                {t("filePrevious")}
              </Button>
            ) : null}
            {/* A type with no preview already is its download link. */}
            {large?.state === "ready" && kindOf(large.type) !== "other" ? (
              <a
                className={buttonVariants({ size: "sm", variant: "ghost" })}
                // oxlint-disable-next-line grist/http-url -- a blob: URL of the attachment the widget fetched
                href={large.url}
                download={open === null ? undefined : name(open)}
                data-address={large.address}
              >
                <DownloadIcon />
                {t("fileSave")}
              </a>
            ) : null}
            {ids.length > 1 ? (
              <Button type="button" size="sm" variant="outline" onClick={() => step(1)}>
                {t("fileNext")}
                <ChevronRightIcon />
              </Button>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
